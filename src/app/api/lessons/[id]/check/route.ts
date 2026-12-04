import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runMasteryCheck } from "@/lib/gemini/mastery";
import { rateLimit } from "@/lib/rate-limit";
import {
  normalizeLessonContent,
  type CheckQuestion,
  type LessonContent,
} from "@/lib/schemas/lesson";
import {
  getUserProfile,
  saveLearnerLearning,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import {
  adaptLearnerAfterCheck,
  recordMisconception,
} from "@/lib/learner/adapt";
import { emptyLearnerProfile } from "@/lib/learner/types";
import {
  buildLearnerContext,
  getLearnerProfile,
} from "@/lib/learner/context";
import { diagnoseMisconception } from "@/lib/agents/diagnose";
import { answersMatchLocally } from "@/lib/lesson/gradeLocally";
import { withTimeout } from "@/lib/utils/withTimeout";
import type { MasteryCheckResult } from "@/lib/schemas/lesson";

export const maxDuration = 60;

function toLessonContent(raw: Record<string, unknown>): LessonContent {
  const {
    lessonId: _id,
    userId: _uid,
    createdAt: _c,
    updatedAt: _u,
    parentLessonId: _p,
    clarificationNeeded: _cl,
    mastery: _m,
    ...content
  } = raw;
  return normalizeLessonContent(content);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`mastery:${token.uid}`, 20, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many check attempts." }, { status: 429 });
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

    const body = (await request.json()) as {
      studentAnswer?: string;
      checkPrompt?: string;
    };
    const studentAnswer = body.studentAnswer?.trim();
    if (!studentAnswer) {
      return NextResponse.json(
        { error: "Type your answer to the check question." },
        { status: 400 },
      );
    }

    const lesson = toLessonContent(data as Record<string, unknown>);
    const mastery = (data.mastery || {}) as {
      status?: string;
      currentCheck?: CheckQuestion;
      attempts?: Array<Record<string, unknown>>;
    };

    const check: CheckQuestion | undefined =
      mastery.currentCheck ||
      lesson.checkQuestion ||
      (lesson.practiceQuestion
        ? {
            prompt: lesson.practiceQuestion,
            expectedAnswer: String(lesson.finalAnswer).slice(0, 200),
            conceptFocus:
              lesson.conceptsRequired?.[0] || lesson.topic || "core idea",
            hint: "",
          }
        : undefined);

    if (!check?.prompt) {
      return NextResponse.json(
        { error: "This lesson has no check question yet." },
        { status: 400 },
      );
    }

    // If client is answering a later check, prefer matching prompt from body.
    const activeCheck =
      body.checkPrompt &&
      mastery.currentCheck &&
      body.checkPrompt === mastery.currentCheck.prompt
        ? mastery.currentCheck
        : check;

    const priorMisses = (mastery.attempts || []).filter(
      (a) => a.isCorrect === false,
    ).length;

    const user = await getUserProfile(token.uid);
    const learner = await getLearnerProfile(token.uid);

    let result: MasteryCheckResult;
    if (
      activeCheck.expectedAnswer &&
      answersMatchLocally(studentAnswer, activeCheck.expectedAnswer)
    ) {
      result = {
        isCorrect: true,
        feedback: "Yes — that matches. Nice work.",
        misconception: "",
        reteach: "",
        masteryStatus: "MASTERED",
        nextCheck: null,
      };
    } else {
      try {
        result = await withTimeout(
          runMasteryCheck({
            lesson,
            check: activeCheck,
            studentAnswer,
            priorMisses,
            learnerContext: buildLearnerContext(
              learner.profile || user?.profile,
              learner.learning || user?.learning,
            ),
          }),
          35_000,
          "Quick check grading",
        );
      } catch (gradeErr) {
        console.error("mastery model failed/timed out", gradeErr);
        const localOk =
          !!activeCheck.expectedAnswer &&
          answersMatchLocally(studentAnswer, activeCheck.expectedAnswer);
        result = {
          isCorrect: localOk,
          feedback: localOk
            ? "Yes — that matches."
            : "We couldn't reach the grader in time. Compare with the expected idea and try again.",
          misconception: localOk ? "" : "grading timeout",
          reteach: localOk
            ? ""
            : `Expected something like: ${activeCheck.expectedAnswer || lesson.finalAnswer}`,
          masteryStatus: localOk
            ? "MASTERED"
            : priorMisses >= 1
              ? "STRUGGLING"
              : "LEARNING",
          nextCheck: localOk
            ? null
            : {
                prompt: activeCheck.prompt,
                expectedAnswer: activeCheck.expectedAnswer,
                conceptFocus: activeCheck.conceptFocus,
                hint: activeCheck.hint || "",
              },
        };
      }
    }

    const now = new Date().toISOString();
    const attempt = {
      prompt: activeCheck.prompt,
      studentAnswer,
      isCorrect: result.isCorrect,
      feedback: result.feedback,
      misconception: result.misconception,
      reteach: result.reteach,
      masteryStatus: result.masteryStatus,
      createdAt: now,
    };

    const nextCheck =
      result.isCorrect || !result.nextCheck ? null : result.nextCheck;

    await ref.set(
      {
        mastery: {
          status: result.masteryStatus,
          currentCheck: nextCheck || activeCheck,
          latestAttempt: attempt,
          attempts: [...(mastery.attempts || []), attempt].slice(-12),
          updatedAt: now,
        },
        updatedAt: now,
      },
      { merge: true },
    );

    let diagnosis = null;
    // Keep adapting the learner profile from quiz outcomes.
    if (user?.profile?.onboardingCompleted || learner.profile.onboardingCompleted) {
      const recent = [...(mastery.attempts || []), attempt];
      let streak = 0;
      for (let i = recent.length - 1; i >= 0; i--) {
        if (recent[i]?.isCorrect) streak += 1;
        else break;
      }
      const adapted = adaptLearnerAfterCheck(
        learner.profile || user?.profile || emptyLearnerProfile(),
        {
          subject: lesson.subject || "General",
          conceptFocus: activeCheck.conceptFocus,
          isCorrect: result.isCorrect,
          recentCorrectStreak: streak,
        },
      );
      let learning = learner.learning;
      if (!result.isCorrect) {
        try {
          diagnosis = await withTimeout(
            diagnoseMisconception({
              problem: activeCheck.prompt,
              correctStep: {
                expected: activeCheck.expectedAnswer,
                goal: activeCheck.conceptFocus,
              },
              studentAnswer,
              learnerContext: buildLearnerContext(adapted, learning),
              priorCount:
                learning.misconceptions.find(
                  (m) =>
                    m.topic.toLowerCase() ===
                    (activeCheck.conceptFocus || lesson.topic).toLowerCase(),
                )?.count || 0,
            }),
            20_000,
            "Misconception diagnosis",
          );
          const recorded = recordMisconception(learning, {
            topic: activeCheck.conceptFocus || lesson.topic,
            type: diagnosis.type,
            description: diagnosis.whatTheyDid,
          });
          learning = recorded.learning;
        } catch (diagErr) {
          console.warn("diagnose on check failed", diagErr);
        }
      }
      try {
        await saveLearnerProfile(token.uid, adapted, learning);
        await saveLearnerLearning(token.uid, learning);
      } catch (adaptErr) {
        console.warn("learner adapt failed", adaptErr);
      }
    }

    return NextResponse.json({
      result: {
        isCorrect: result.isCorrect,
        feedback: result.feedback,
        misconception: result.misconception,
        reteach: result.reteach,
        masteryStatus: result.masteryStatus,
        diagnosis,
        nextCheck: nextCheck
          ? {
              prompt: nextCheck.prompt,
              conceptFocus: nextCheck.conceptFocus,
              hint: nextCheck.hint || "",
              // expectedAnswer stays server-side
            }
          : null,
      },
      masteryStatus: result.masteryStatus,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("mastery check failed", error);
    const message =
      error instanceof Error ? error.message : "Could not check your answer.";
    const friendly = /resource.?exhausted|429/i.test(message)
      ? "Gemini is busy right now. Wait a moment and try again."
      : message;
    return NextResponse.json({ error: friendly }, { status: 500 });
  }
}
