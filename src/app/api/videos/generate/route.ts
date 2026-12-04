import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  VIDEO_CREDIT_COST,
  chargeVideoCredits,
  getUserCredits,
} from "@/lib/credits/credits";
import { VIDEO_ENABLED } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";


export async function POST(request: Request) {
  try {
    if (!VIDEO_ENABLED) {
      return NextResponse.json(
        {
          error:
            "Video lessons are temporarily unavailable for this demo. Use written mode.",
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
        reused: true,
        message: "A completed video already exists for this lesson. Replay is free.",
      });
    }

    const credits = await getUserCredits(token.uid);
    if (credits < VIDEO_CREDIT_COST) {
      return NextResponse.json(
        {
          error: `You need ${VIDEO_CREDIT_COST} credits to generate this video. Your current balance is insufficient.`,
          credits,
          required: VIDEO_CREDIT_COST,
        },
        { status: 402 },
      );
    }

    const generationId = randomUUID();

    try {
      const charged = await chargeVideoCredits({
        uid: token.uid,
        generationId,
        lessonId: body.lessonId,
        clientRequestId: body.clientRequestId,
      });

      // Kick async processing without blocking the HTTP response for long
      const origin = new URL(request.url).origin;
      const workerSecret = process.env.VIDEO_WORKER_SECRET || "dev-secret";
      void fetch(`${origin}/api/videos/${generationId}/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": workerSecret,
        },
        body: JSON.stringify({}),
      }).catch((err) => console.error("Failed to enqueue video process", err));

      return NextResponse.json({
        generationId,
        status: "QUEUED",
        credits: charged.credits,
        creditsCharged: VIDEO_CREDIT_COST,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Charge failed";
      if (message.startsWith("DUPLICATE_REQUEST:")) {
        const existingId = message.split(":")[1];
        const snap = await getAdminDb()
          .collection("videoGenerations")
          .doc(existingId!)
          .get();
        return NextResponse.json({
          generation: snap.data(),
          reused: true,
        });
      }
      if (message === "INSUFFICIENT_CREDITS") {
        return NextResponse.json(
          {
            error: `You need ${VIDEO_CREDIT_COST} credits to generate this video. Your current balance is insufficient.`,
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
    console.error("video generate failed", error);
    return NextResponse.json({ error: "Failed to start video generation." }, { status: 500 });
  }
}
