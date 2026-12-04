import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";
import type { PreferredLanguage } from "@/lib/types";
import type { WorksheetQuestion } from "@/lib/schemas/worksheet";
import { friendlyAiError } from "@/lib/ai/model";
import { withTimeout } from "@/lib/utils/withTimeout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (nested !== undefined) out[key] = stripUndefined(nested);
    }
    return out as T;
  }
  return value;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`lesson:${token.uid}`, 10, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many lesson requests. Please wait a moment." },
        { status: 429 },
      );
    }

    const { id: worksheetId } = await context.params;
    const body = (await request.json()) as {
      questionId?: string;
      explanationMode?: "written" | "video";
      language?: PreferredLanguage;
    };

    if (!body.questionId) {
      return NextResponse.json(
        { error: "Pick a question to solve." },
        { status: 400 },
      );
    }

    const ref = getAdminDb().collection("worksheets").doc(worksheetId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Worksheet not found." }, { status: 404 });
    }
    const worksheet = snap.data()!;
    if (worksheet.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const questions = (worksheet.questions || []) as WorksheetQuestion[];
    const question = questions.find((q) => q.id === body.questionId);
    if (!question) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }

    // If already completed with a lesson, just reopen it.
    if (question.status === "completed" && question.lessonId) {
      return NextResponse.json({
        lessonId: question.lessonId,
        reused: true,
        worksheetId,
        questionId: question.id,
      });
    }

    const profile = await getUserProfile(token.uid);
    const language =
      body.language ||
      (worksheet.language === "ur" ? "ur" : "en") ||
      "en";

    // Mark in progress before the long Gemini call.
    const inProgressQuestions = questions.map((q) =>
      q.id === question.id
        ? { ...q, status: "in_progress" as const }
        : q,
    );
    await ref.set(
      {
        questions: inProgressQuestions,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    const learner = await getLearnerProfile(token.uid);
    let lesson;
    try {
      lesson = await withTimeout(
        runTeachingAgent({
          question: `Worksheet: ${worksheet.title || "Homework"}
Subject hint: ${worksheet.subject || "General"}
Question ${question.label}:
${question.prompt}`,
          language: language as PreferredLanguage,
          inputType: "UPLOAD",
          explanationMode: body.explanationMode === "video" ? "video" : "written",
          learningLevel: profile?.learningLevel,
          learnerContext: buildLearnerContext(
            learner.profile || profile?.profile,
            learner.learning || profile?.learning,
          ),
          mode: "guide",
        }),
        150_000,
        "Worksheet solve",
      );
    } catch (solveErr) {
      console.error("worksheet solve agent failed", solveErr);
      await ref.set(
        {
          questions: questions.map((q) =>
            q.id === question.id ? { ...q, status: "pending" as const } : q,
          ),
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      const msg = friendlyAiError(solveErr);
      return NextResponse.json(
        {
          error: /timed out/i.test(msg)
            ? "That question took too long. Try again or solve it from Home."
            : msg,
        },
        { status: /timed out/i.test(msg) ? 504 : 500 },
      );
    }

    const lessonId = randomUUID();
    const now = new Date().toISOString();
    const document = stripUndefined({
      lessonId,
      userId: token.uid,
      worksheetId,
      worksheetQuestionId: question.id,
      worksheetQuestionLabel: question.label,
      ...lesson,
      createdAt: now,
      updatedAt: now,
      clarificationNeeded: lesson.verificationStatus === "NEEDS_CLARIFICATION",
    });
    await getAdminDb().collection("lessons").doc(lessonId).set(document);

    const completedQuestions = inProgressQuestions.map((q) =>
      q.id === question.id
        ? {
            ...q,
            status: "completed" as const,
            lessonId,
          }
        : q,
    );
    await ref.set(
      {
        questions: completedQuestions,
        updatedAt: now,
      },
      { merge: true },
    );

    return NextResponse.json({
      lessonId,
      worksheetId,
      questionId: question.id,
      reused: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("worksheet solve failed", error);
    return NextResponse.json(
      { error: friendlyAiError(error) },
      { status: 500 },
    );
  }
}
