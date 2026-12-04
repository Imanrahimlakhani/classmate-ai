import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { evaluateAttempt } from "@/lib/agents/evaluateAttempt";
import { diagnoseMisconception } from "@/lib/agents/diagnose";
import { reexplainLesson, pickNextReexplainStyle } from "@/lib/agents/reexplain";
import type { GuideState, GuideStep } from "@/lib/agents/schemas";
import {
  getUserProfile,
  saveLearnerLearning,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import {
  buildLearnerContext,
  getLearnerProfile,
} from "@/lib/learner/context";
import {
  recordMisconception,
  rememberStyleTried,
} from "@/lib/learner/adapt";
import { emptyGuideState } from "@/lib/agents/solveGuide";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function ensureGuideState(steps: GuideStep[], raw?: GuideState | null): GuideState {
  if (raw?.stepsProgress?.length) return raw;
  return emptyGuideState(steps);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`guide:${token.uid}`, 40, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
    }

    const { id } = await context.params;
    const ref = getAdminDb().collection("lessons").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const data = snap.data()!;
    if (data.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const steps = (data.guideSteps || []) as GuideStep[];
    if (!steps.length) {
      return NextResponse.json(
        { error: "This lesson has no guided steps." },
        { status: 400 },
      );
    }

    const body = (await request.json()) as {
      action?: "attempt" | "hint" | "reveal" | "reexplain";
      attempt?: string;
      hintLevel?: 1 | 2;
    };
    const action = body.action || "attempt";
    let guideState = ensureGuideState(steps, data.guideState as GuideState);
    const idx = Math.min(
      guideState.currentStepIndex,
      Math.max(0, steps.length - 1),
    );
    const step = steps[idx]!;
    const learner = await getLearnerProfile(token.uid);
    const learnerContext = buildLearnerContext(
      learner.profile,
      learner.learning,
    );

    if (action === "hint") {
      const level = body.hintLevel === 2 ? 2 : 1;
      return NextResponse.json({
        hint: level === 2 ? step.hint2 : step.hint1,
        hintLevel: level,
        stepIndex: idx,
        guideState,
      });
    }

    if (action === "reveal") {
      const progress = [...guideState.stepsProgress];
      progress[idx] = {
        ...(progress[idx] || { stepId: step.id, attempts: 0 }),
        stepId: step.id,
        status: "revealed",
        attempts: (progress[idx]?.attempts || 0) + 1,
      };
      const nextIndex = Math.min(idx + 1, steps.length - 1);
      const completed = idx >= steps.length - 1;
      if (!completed && progress[nextIndex]) {
        progress[nextIndex] = {
          ...progress[nextIndex]!,
          status: "active",
        };
      }
      guideState = {
        ...guideState,
        stepsProgress: progress,
        currentStepIndex: completed ? idx : nextIndex,
        completed,
        updatedAt: new Date().toISOString(),
      };
      await ref.set({ guideState, updatedAt: guideState.updatedAt }, { merge: true });
      return NextResponse.json({
        revealed: {
          expected: step.expected,
          explanation: step.explanation,
        },
        guideState,
        completed,
      });
    }

    if (action === "reexplain") {
      const style = pickNextReexplainStyle({
        profile: learner.profile,
        learning: learner.learning,
        topic: String(data.topic || "lesson"),
      });
      const rewritten = await reexplainLesson({
        style,
        lessonSummary: step.explanation,
        finalAnswer: step.expected,
        learnerContext,
        topic: String(data.topic || "lesson"),
      });
      const learning = rememberStyleTried(
        learner.learning,
        String(data.topic || "lesson"),
        style,
      );
      try {
        await saveLearnerLearning(token.uid, learning);
      } catch {
        // non-fatal
      }
      return NextResponse.json({
        style: rewritten.style,
        opener: rewritten.opener,
        content: rewritten.content,
        guideState,
      });
    }

    // attempt
    const attempt = (body.attempt || "").trim();
    if (!attempt) {
      return NextResponse.json(
        { error: "Type your answer for this step." },
        { status: 400 },
      );
    }

    const evaluation = await evaluateAttempt({
      step,
      attempt,
      learnerContext,
      subject: String(data.subject || "Math"),
    });

    const progress = [...guideState.stepsProgress];
    const prev = progress[idx] || {
      stepId: step.id,
      status: "active" as const,
      attempts: 0,
    };
    const attempts = (prev.attempts || 0) + 1;

    if (evaluation.correct) {
      progress[idx] = {
        ...prev,
        status: "completed",
        attempts,
        lastAttempt: attempt,
      };
      const completed = idx >= steps.length - 1;
      const nextIndex = Math.min(idx + 1, steps.length - 1);
      if (!completed && progress[nextIndex]) {
        progress[nextIndex] = { ...progress[nextIndex]!, status: "active" };
      }
      guideState = {
        ...guideState,
        stepsProgress: progress,
        currentStepIndex: completed ? idx : nextIndex,
        completed,
        updatedAt: new Date().toISOString(),
      };
      await ref.set({ guideState, updatedAt: guideState.updatedAt }, { merge: true });
      return NextResponse.json({
        evaluation,
        diagnosis: null,
        guideState,
        completed,
        nextStepIndex: guideState.currentStepIndex,
      });
    }

    progress[idx] = {
      ...prev,
      status: "active",
      attempts,
      lastAttempt: attempt,
    };
    guideState = {
      ...guideState,
      stepsProgress: progress,
      updatedAt: new Date().toISOString(),
    };

    let diagnosis = null;
    if (attempts >= 1) {
      const prior = learner.learning.misconceptions.find(
        (m) =>
          m.topic.toLowerCase() === String(data.topic || "").toLowerCase(),
      );
      diagnosis = await diagnoseMisconception({
        problem: String(data.extractedQuestion || data.originalQuestion || ""),
        correctStep: step,
        studentAnswer: attempt,
        learnerContext,
        priorCount: prior?.count || 0,
      });
      const recorded = recordMisconception(learner.learning, {
        topic: String(data.topic || "lesson"),
        type: diagnosis.type,
        description: diagnosis.whatTheyDid,
      });
      try {
        await saveLearnerLearning(token.uid, recorded.learning);
        const user = await getUserProfile(token.uid);
        if (user?.profile) {
          await saveLearnerProfile(token.uid, user.profile, recorded.learning);
        }
      } catch (err) {
        console.warn("misconception persist failed", err);
      }
    }

    await ref.set({ guideState, updatedAt: guideState.updatedAt }, { merge: true });

    return NextResponse.json({
      evaluation,
      diagnosis,
      guideState,
      completed: false,
      hintSuggestion: attempts === 1 ? step.hint1 : step.hint2,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("guide action failed", error);
    const message =
      error instanceof Error ? error.message : "Could not process your step.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
