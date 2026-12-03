import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import type { PreferredLanguage } from "@/lib/types";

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
    };
    if (!body.question?.trim()) {
      return NextResponse.json({ error: "Follow-up question required." }, { status: 400 });
    }

    const composed = `Previous lesson subject: ${parent.subject}
Previous topic: ${parent.topic}
Previous question: ${parent.extractedQuestion}
Previous final answer: ${parent.finalAnswer}

Follow-up question from the student:
${body.question.trim()}`;

    const lesson = await runTeachingAgent({
      question: composed,
      language: body.language || parent.language || "en",
      inputType: "TEXT",
      explanationMode: "written",
    });

    const lessonId = randomUUID();
    const now = new Date().toISOString();
    const document = {
      lessonId,
      userId: token.uid,
      parentLessonId: id,
      ...lesson,
      createdAt: now,
      updatedAt: now,
    };
    await getAdminDb().collection("lessons").doc(lessonId).set(document);
    return NextResponse.json({ lesson: document });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("follow-up failed", error);
    return NextResponse.json({ error: "Failed to process follow-up." }, { status: 500 });
  }
}
