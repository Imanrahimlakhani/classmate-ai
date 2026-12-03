import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import {
  VIDEO_CREDIT_COST,
  chargeVideoCredits,
  getUserCredits,
  getUserProfile,
} from "@/lib/credits/credits";
import type { PreferredLanguage } from "@/lib/types";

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
    const limited = rateLimit(`followup:${token.uid}`, 15, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }

    const { id } = await context.params;
    const snap = await getAdminDb().collection("lessons").doc(id).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const parent = snap.data()!;
    if (parent.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const body = (await request.json()) as {
      question?: string;
      language?: PreferredLanguage;
      explanationMode?: "written" | "video";
    };
    if (!body.question?.trim()) {
      return NextResponse.json(
        { error: "Follow-up question required." },
        { status: 400 },
      );
    }

    const explanationMode =
      body.explanationMode === "video" ? "video" : "written";

    if (explanationMode === "video") {
      const credits = await getUserCredits(token.uid);
      if (credits < VIDEO_CREDIT_COST) {
        return NextResponse.json(
          {
            error: `You need ${VIDEO_CREDIT_COST} credits for a video follow-up. You have ${credits}.`,
            required: VIDEO_CREDIT_COST,
            credits,
          },
          { status: 402 },
        );
      }
    }

    const composed = `Previous lesson subject: ${parent.subject || "General"}
Previous topic: ${parent.topic || "Follow-up"}
Previous question: ${parent.extractedQuestion || parent.originalQuestion || "(previous lesson)"}
Previous final answer: ${parent.finalAnswer || "(see previous lesson)"}

The student is asking a follow-up about that lesson. Stay consistent with the previous solution unless they are correcting a mistake.
Answer clearly as a friendly teacher.

Follow-up question from the student:
${body.question.trim()}`;

    const profile = await getUserProfile(token.uid);
    const lesson = await runTeachingAgent({
      question: composed,
      language: body.language || (parent.language as PreferredLanguage) || "en",
      inputType: "TEXT",
      explanationMode,
      learningLevel: profile?.learningLevel,
    });

    const lessonId = randomUUID();
    const now = new Date().toISOString();
    const document = stripUndefined({
      lessonId,
      userId: token.uid,
      parentLessonId: id,
      ...lesson,
      createdAt: now,
      updatedAt: now,
      clarificationNeeded: lesson.verificationStatus === "NEEDS_CLARIFICATION",
    });
    await getAdminDb().collection("lessons").doc(lessonId).set(document);

    let generationId: string | undefined;
    if (explanationMode === "video") {
      generationId = randomUUID();
      const clientRequestId = randomUUID();
      await chargeVideoCredits({
        uid: token.uid,
        generationId,
        lessonId,
        clientRequestId,
      });

      const origin = new URL(request.url).origin;
      const workerSecret = process.env.VIDEO_WORKER_SECRET || "dev-secret";
      void fetch(`${origin}/api/videos/${generationId}/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": workerSecret,
        },
        body: JSON.stringify({}),
      }).catch((err) =>
        console.error("Failed to enqueue follow-up video process", err),
      );
    }

    return NextResponse.json({
      lesson: document,
      generationId,
      explanationMode,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("follow-up failed", error);
    const message =
      error instanceof Error ? error.message : "Failed to process follow-up.";
    const friendly = /resource.?exhausted|429/i.test(message)
      ? "Gemini is busy right now (rate limit). Wait a few seconds and try the follow-up again."
      : message;
    return NextResponse.json({ error: friendly }, { status: 500 });
  }
}
