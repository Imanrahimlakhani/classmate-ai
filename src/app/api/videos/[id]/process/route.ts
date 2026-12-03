import { NextResponse } from "next/server";
import path from "path";
import os from "os";
import { getAdminDb } from "@/lib/firebase/admin";
import { renderLessonVideo } from "@/lib/video/render";
import { uploadVideoFile } from "@/lib/storage/gcs";
import { refundVideoCredits } from "@/lib/credits/credits";
import type { PreferredLanguage } from "@/lib/types";
import type { VideoScene } from "@/lib/schemas/lesson";

async function setStatus(
  generationId: string,
  status: string,
  extra: Record<string, unknown> = {},
) {
  await getAdminDb()
    .collection("videoGenerations")
    .doc(generationId)
    .set({ status, ...extra }, { merge: true });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const secret = request.headers.get("x-worker-secret");
  const expected = process.env.VIDEO_WORKER_SECRET || "dev-secret";
  if (secret !== expected) {
    return NextResponse.json({ error: "Unauthorized worker." }, { status: 401 });
  }

  const { id: generationId } = await context.params;
  const genRef = getAdminDb().collection("videoGenerations").doc(generationId);
  const genSnap = await genRef.get();
  if (!genSnap.exists) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const generation = genSnap.data()!;
  // Allow retry when a previous attempt died after marking UPLOADING.
  if (["COMPLETED", "RENDERING"].includes(generation.status)) {
    return NextResponse.json({ ok: true, status: generation.status });
  }
  if (generation.status === "UPLOADING") {
    const updatedAt = Date.parse(String(generation.updatedAt || generation.completedAt || 0));
    const stuckMs = Date.now() - (Number.isFinite(updatedAt) ? updatedAt : 0);
    if (stuckMs < 2 * 60 * 1000) {
      return NextResponse.json({ ok: true, status: generation.status });
    }
  }

  try {
    await setStatus(generationId, "PROCESSING");

    const lessonSnap = await getAdminDb()
      .collection("lessons")
      .doc(String(generation.lessonId))
      .get();
    if (!lessonSnap.exists) {
      throw new Error("Lesson missing for video generation.");
    }
    const lesson = lessonSnap.data()!;
    const scenes = (lesson.videoScenes || []) as VideoScene[];
    if (!scenes.length) {
      throw new Error("Lesson has no video scenes.");
    }

    await setStatus(generationId, "RENDERING");
    const outputDir = path.join(os.tmpdir(), "classmate-videos", generationId);
    const rendered = await renderLessonVideo({
      scenes,
      outputDir,
      language: (lesson.language || "en") as PreferredLanguage,
      generationId,
    });

    await setStatus(generationId, "UPLOADING");
    const storagePath = `videos/${generation.userId}/${generation.lessonId}/${generationId}.mp4`;
    const gsUri = await uploadVideoFile(rendered.outputPath, storagePath);

    const completedAt = new Date().toISOString();
    await genRef.set(
      {
        status: "COMPLETED",
        storagePath: gsUri,
        completedAt,
        durationSec: rendered.durationSec,
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, status: "COMPLETED" });
  } catch (error) {
    console.error("video process failed", error);
    const message = error instanceof Error ? error.message : "Video rendering failed";
    await setStatus(generationId, "FAILED", { errorMessage: message });
    try {
      await refundVideoCredits(String(generation.userId), generationId);
    } catch (refundError) {
      console.error("refund failed", refundError);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
