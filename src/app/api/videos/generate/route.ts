import { NextResponse, after } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  VIDEO_CREDIT_COST,
  enqueueVisualGeneration,
  getUserCredits,
} from "@/lib/credits/credits";
import { VIDEO_ENABLED } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";
import { runVisualGeneration } from "@/lib/visual/runVisualGeneration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    if (!VIDEO_ENABLED) {
      return NextResponse.json(
        {
          error:
            "Visual lessons are temporarily unavailable. Use written mode.",
        },
        { status: 503 },
      );
    }
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`video:${token.uid}`, 5, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many video requests." }, { status: 429 });
    }

    const body = (await request.json()) as {
      lessonId?: string;
      clientRequestId?: string;
    };

    if (!body.lessonId || !body.clientRequestId) {
      return NextResponse.json(
        { error: "lessonId and clientRequestId are required." },
        { status: 400 },
      );
    }

    const lessonSnap = await getAdminDb()
      .collection("lessons")
      .doc(body.lessonId)
      .get();
    if (!lessonSnap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const lesson = lessonSnap.data()!;
    if (lesson.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const existingCompleted = await getAdminDb()
      .collection("videoGenerations")
      .where("lessonId", "==", body.lessonId)
      .where("userId", "==", token.uid)
      .where("status", "==", "COMPLETED")
      .limit(1)
      .get();

    if (!existingCompleted.empty) {
      const existing = existingCompleted.docs[0]!.data();
      return NextResponse.json({
        generation: existing,
        generationId: existing.generationId || existingCompleted.docs[0]!.id,
        reused: true,
        message: "A completed visual lesson already exists. Replay is free.",
      });
    }

    const credits = await getUserCredits(token.uid);
    if (credits < VIDEO_CREDIT_COST) {
      return NextResponse.json(
        {
          error: `You need ${VIDEO_CREDIT_COST} credits for a visual lesson. Your current balance is insufficient.`,
          credits,
          required: VIDEO_CREDIT_COST,
        },
        { status: 402 },
      );
    }

    const generationId = randomUUID();

    try {
      // Enqueue only — charge happens when the job reaches Ready/COMPLETED.
      const enqueued = await enqueueVisualGeneration({
        uid: token.uid,
        generationId,
        lessonId: body.lessonId,
        clientRequestId: body.clientRequestId,
      });

      const job = runVisualGeneration(generationId).catch((err) => {
        console.error(`[visual] job crashed jobId=${generationId}`, err);
        return { ok: false as const, status: "FAILED", error: String(err) };
      });
      after(async () => {
        console.info(`[visual] after() await jobId=${generationId}`);
        await job;
      });

      // Never block the HTTP response on the full pipeline (avoids mid-gen remounts).
      return NextResponse.json({
        generationId,
        status: "QUEUED",
        kind: "visual_lesson",
        credits: enqueued.credits,
        creditsCharged: 0,
        chargeWhenReady: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Enqueue failed";
      if (message.startsWith("DUPLICATE_REQUEST:")) {
        const existingId = message.split(":")[1];
        const snap = await getAdminDb()
          .collection("videoGenerations")
          .doc(existingId!)
          .get();
        return NextResponse.json({
          generation: snap.data(),
          generationId: existingId,
          reused: true,
        });
      }
      if (message === "INSUFFICIENT_CREDITS") {
        return NextResponse.json(
          {
            error: `You need ${VIDEO_CREDIT_COST} credits for a visual lesson. Your current balance is insufficient.`,
          },
          { status: 402 },
        );
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("visual lesson generate failed", error);
    return NextResponse.json(
      { error: "Failed to start visual lesson generation." },
      { status: 500 },
    );
  }
}
