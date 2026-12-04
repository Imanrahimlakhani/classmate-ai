import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { VIDEO_ENABLED } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Free retry for a failed visual lesson — creates a new generation doc
 * without charging credits again (prior attempt already refunded or failed).
 */
export async function POST(request: Request) {
  try {
    if (!VIDEO_ENABLED) {
      return NextResponse.json(
        { error: "Visual lessons are temporarily unavailable." },
        { status: 503 },
      );
    }
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`video-retry:${token.uid}`, 8, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many retries. Wait a minute." }, { status: 429 });
    }

    const body = (await request.json()) as { lessonId?: string };
    if (!body.lessonId) {
      return NextResponse.json({ error: "lessonId required." }, { status: 400 });
    }

    const lessonSnap = await getAdminDb()
      .collection("lessons")
      .doc(body.lessonId)
      .get();
    if (!lessonSnap.exists || lessonSnap.data()?.userId !== token.uid) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }

    const failed = await getAdminDb()
      .collection("videoGenerations")
      .where("lessonId", "==", body.lessonId)
      .where("userId", "==", token.uid)
      .limit(10)
      .get();

    const hasFailedOrRefunded = failed.docs.some((d) => {
      const s = String(d.data().status || "");
      return s === "FAILED" || s === "REFUNDED";
    });
    if (!hasFailedOrRefunded && !failed.empty) {
      const latest = failed.docs[0]!.data();
      if (latest.status === "COMPLETED") {
        return NextResponse.json({
          generationId: latest.generationId || failed.docs[0]!.id,
          status: "COMPLETED",
          reused: true,
        });
      }
    }

    const generationId = randomUUID();
    const now = new Date().toISOString();
    await getAdminDb()
      .collection("videoGenerations")
      .doc(generationId)
      .set({
        generationId,
        lessonId: body.lessonId,
        userId: token.uid,
        status: "QUEUED",
        kind: "visual_lesson",
        creditsCharged: 0,
        refundStatus: "NONE",
        freeRetry: true,
        createdAt: now,
        updatedAt: now,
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
    }).catch((err) => console.error("Failed to enqueue retry process", err));

    return NextResponse.json({ generationId, status: "QUEUED" });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("video retry failed", error);
    return NextResponse.json(
      { error: "Could not retry visual lesson." },
      { status: 500 },
    );
  }
}
