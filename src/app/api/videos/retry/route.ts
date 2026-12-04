import { NextResponse, after } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { VIDEO_ENABLED } from "@/lib/config";
import { rateLimit } from "@/lib/rate-limit";
import { runVisualGeneration } from "@/lib/visual/runVisualGeneration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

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

    const job = runVisualGeneration(generationId).catch((err) => {
      console.error(`[visual] retry job crashed jobId=${generationId}`, err);
      return { ok: false as const, status: "FAILED", error: String(err) };
    });
    after(async () => {
      console.info(`[visual] after() retry await jobId=${generationId}`);
      await job;
    });
    if (process.env.NODE_ENV !== "production") {
      console.info(`[visual] DEV await retry jobId=${generationId}`);
      const result = await job;
      return NextResponse.json({
        generationId,
        status: result.status || "QUEUED",
        error: "error" in result ? result.error : undefined,
      });
    }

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
