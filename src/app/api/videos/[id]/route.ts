import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { getSignedVideoUrl } from "@/lib/storage/gcs";
import { refundVideoCredits } from "@/lib/credits/credits";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";

/** Fail + refund if still mid-pipeline after 60s (server-side, on poll). */
const STUCK_MS = 60_000;
const ACTIVE = new Set([
  "QUEUED",
  "PROCESSING",
  "PLANNING",
  "VERIFYING",
  "VOICING",
  "RECORDING",
  "RENDERING",
  "UPLOADING",
]);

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

/** If a job has been mid-pipeline > 5 min, mark failed and refund. */
async function failStuckIfNeeded(
  generationId: string,
  generation: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const status = String(generation.status || "");
  if (!ACTIVE.has(status)) return generation;

  const updated = Date.parse(
    String(generation.updatedAt || generation.createdAt || 0),
  );
  if (!Number.isFinite(updated) || Date.now() - updated < STUCK_MS) {
    return generation;
  }

  const message =
    "Visual lesson got stuck while planning. Credits refunded — tap Retry (free).";
  const now = new Date().toISOString();
  const ref = getAdminDb().collection("videoGenerations").doc(generationId);
  await ref.set(
    {
      status: "FAILED",
      errorMessage: message,
      updatedAt: now,
      phase: "failed_stuck_on_open",
    },
    { merge: true },
  );

  try {
    await refundVideoCredits(String(generation.userId), generationId);
    await ref.set(
      {
        status: "REFUNDED",
        refundStatus: "REFUNDED",
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    return {
      ...generation,
      status: "REFUNDED",
      refundStatus: "REFUNDED",
      errorMessage: message,
      updatedAt: now,
    };
  } catch (err) {
    console.error("stuck refund on open failed", err);
    return {
      ...generation,
      status: "FAILED",
      errorMessage: message,
      updatedAt: now,
    };
  }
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
    let generation = snap.data()! as Record<string, unknown>;
    if (generation.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    generation = await failStuckIfNeeded(id, generation);

    // Also clear the user's other stuck jobs (e.g. prior 5-credit charges).
    void (async () => {
      try {
        const others = await getAdminDb()
          .collection("videoGenerations")
          .where("userId", "==", token.uid)
          .limit(20)
          .get();
        for (const doc of others.docs) {
          if (doc.id === id) continue;
          await failStuckIfNeeded(doc.id, doc.data() as Record<string, unknown>);
        }
      } catch (err) {
        console.warn("bulk stuck cleanup skipped", err);
      }
    })();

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
        progressPct:
          typeof generation.progressPct === "number"
            ? generation.progressPct
            : null,
        progressLabel:
          typeof generation.progressLabel === "string"
            ? generation.progressLabel
            : null,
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
