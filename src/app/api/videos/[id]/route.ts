import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { getSignedVideoUrl } from "@/lib/storage/gcs";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";

async function signVisualPlan(
  plan: VisualLessonPlan | null | undefined,
): Promise<VisualLessonPlan | null> {
  if (!plan?.scenes?.length) return plan ?? null;
  const scenes = await Promise.all(
    plan.scenes.map(async (scene) => {
      if (!scene.audioStoragePath) return scene;
      try {
        const audioUrl = await getSignedVideoUrl(String(scene.audioStoragePath));
        return { ...scene, audioUrl };
      } catch {
        return scene;
      }
    }),
  );
  return { ...plan, scenes };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const snap = await getAdminDb().collection("videoGenerations").doc(id).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Generation not found." }, { status: 404 });
    }
    const generation = snap.data()!;
    if (generation.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    let videoUrl = generation.videoUrl as string | undefined;
    if (
      generation.status === "COMPLETED" &&
      generation.storagePath &&
      generation.kind !== "visual_lesson"
    ) {
      videoUrl = await getSignedVideoUrl(String(generation.storagePath));
    }

    const shouldSign =
      generation.status === "COMPLETED" ||
      Boolean(generation.partialReady) ||
      generation.status === "VOICING" ||
      generation.status === "RECORDING";

    const visualPlan = shouldSign
      ? await signVisualPlan(generation.visualPlan as VisualLessonPlan)
      : ((generation.visualPlan as VisualLessonPlan | null) ?? null);

    return NextResponse.json({
      generation: {
        ...generation,
        videoUrl,
        visualPlan,
        partialReady: Boolean(generation.partialReady),
        readySceneCount: generation.readySceneCount ?? null,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("get video failed", error);
    const detail =
      error instanceof Error ? error.message : "Failed to load video status.";
    return NextResponse.json(
      {
        error:
          /sign|client_email|credentials|authentication/i.test(detail)
            ? "Lesson audio is ready but playback URL could not be signed yet. Please retry."
            : detail,
      },
      { status: 500 },
    );
  }
}
