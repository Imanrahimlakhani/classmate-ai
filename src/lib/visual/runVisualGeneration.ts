import { getAdminDb } from "@/lib/firebase/admin";
import { refundVideoCredits, getUserProfile } from "@/lib/credits/credits";
import { buildVisualLesson } from "@/lib/visual/buildVisualLesson";
import { normalizeLessonContent } from "@/lib/schemas/lesson";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";
import {
  friendlyAiError,
  getStrongModel,
  resolveLocation,
} from "@/lib/ai/model";

const ACTIVE = new Set([
  "QUEUED",
  "PROCESSING",
  "PLANNING",
  "VERIFYING",
  "VOICING",
  "RECORDING",
]);

async function setStatus(
  generationId: string,
  status: string,
  extra: Record<string, unknown> = {},
) {
  await getAdminDb()
    .collection("videoGenerations")
    .doc(generationId)
    .set(
      { status, updatedAt: new Date().toISOString(), ...extra },
      { merge: true },
    );
}

/**
 * Runs the full visual pipeline in-process (no HTTP self-fetch).
 * Safe to call from `after()` or an awaited route.
 */
export async function runVisualGeneration(generationId: string): Promise<{
  ok: boolean;
  status: string;
  error?: string;
}> {
  const model = getStrongModel();
  const location = resolveLocation();
  const jobStarted = Date.now();
  console.info(
    `[visual] START jobId=${generationId} model=${model} location=${location}`,
  );

  const genRef = getAdminDb().collection("videoGenerations").doc(generationId);
  const genSnap = await genRef.get();
  if (!genSnap.exists) {
    console.error(`[visual] MISSING jobId=${generationId}`);
    return { ok: false, status: "FAILED", error: "Generation not found" };
  }

  const generation = genSnap.data()!;
  if (generation.status === "COMPLETED") {
    console.info(`[visual] SKIP already completed jobId=${generationId}`);
    return { ok: true, status: "COMPLETED" };
  }

  if (ACTIVE.has(String(generation.status))) {
    const updatedAt = Date.parse(
      String(generation.updatedAt || generation.createdAt || 0),
    );
    const stuckMs = Date.now() - (Number.isFinite(updatedAt) ? updatedAt : 0);
    // Allow reclaim if stuck > 45s (previous fire-and-forget often never ran)
    if (stuckMs < 45_000 && generation.status !== "QUEUED") {
      console.info(
        `[visual] SKIP in-flight jobId=${generationId} status=${generation.status}`,
      );
      return { ok: true, status: String(generation.status) };
    }
  }

  // Hard watchdog: planning budget is 60s; whole job fail+refund by 120s.
  let watchdogFired = false;
  const watchdog = setTimeout(() => {
    watchdogFired = true;
    console.error(
      `[visual] WATCHDOG jobId=${generationId} — forcing FAILED after 120s`,
    );
    void (async () => {
      try {
        const snap = await genRef.get();
        const st = String(snap.data()?.status || "");
        if (st === "COMPLETED" || st === "FAILED" || st === "REFUNDED") return;
        await setStatus(generationId, "FAILED", {
          errorMessage:
            "Visual lesson timed out while planning. Credits refunded — tap Retry (free).",
          phase: "watchdog",
          model,
          location,
        });
        await refundVideoCredits(String(generation.userId), generationId);
        await setStatus(generationId, "REFUNDED", {
          refundStatus: "REFUNDED",
          errorMessage:
            "Visual lesson timed out while planning. Credits refunded — tap Retry (free).",
        });
      } catch (err) {
        console.error(`[visual] WATCHDOG refund failed jobId=${generationId}`, err);
      }
    })();
  }, 120_000);

  try {
    await setStatus(generationId, "PROCESSING", {
      kind: "visual_lesson",
      phase: "starting",
      model,
      location,
    });

    const lessonSnap = await getAdminDb()
      .collection("lessons")
      .doc(String(generation.lessonId))
      .get();
    if (!lessonSnap.exists) {
      throw new Error("Lesson missing for visual lesson generation.");
    }
    const lesson = normalizeLessonContent(lessonSnap.data()!);
    const user = await getUserProfile(String(generation.userId));
    const learner = await getLearnerProfile(String(generation.userId));
    const learnerContext = buildLearnerContext(
      learner.profile || user?.profile,
      learner.learning || user?.learning,
    );

    const phaseTimers: Record<string, number> = {};

    const built = await buildVisualLesson({
      lesson,
      userId: String(generation.userId),
      lessonId: String(generation.lessonId),
      generationId,
      learnerContext,
      onPhase: async (phase) => {
        const now = Date.now();
        phaseTimers[phase] = now;
        console.info(
          `[visual] PHASE=${phase} jobId=${generationId} model=${model} location=${location} t+${now - jobStarted}ms`,
        );
        const status =
          phase === "VOICING" || phase === "RECORDING"
            ? "VOICING"
            : phase === "COMPLETED"
              ? "COMPLETED"
              : phase;
        await setStatus(generationId, status, {
          kind: "visual_lesson",
          phase,
          model,
          location,
        });
      },
      onPartialPlan: async (partial, readySceneCount) => {
        console.info(
          `[visual] PARTIAL jobId=${generationId} scenes=${readySceneCount}`,
        );
        await genRef.set(
          {
            status: "VOICING",
            kind: "visual_lesson",
            phase: "VOICING",
            visualPlan: partial,
            readySceneCount,
            updatedAt: new Date().toISOString(),
            partialReady: readySceneCount >= 1,
            model,
            location,
          },
          { merge: true },
        );
      },
      onProgress: async (pct, label) => {
        await genRef.set(
          {
            progressPct: pct,
            progressLabel: label,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      },
    });

    if (watchdogFired) {
      console.warn(`[visual] completed after watchdog jobId=${generationId}`);
    }

    const completedAt = new Date().toISOString();
    await genRef.set(
      {
        status: "COMPLETED",
        kind: "visual_lesson",
        phase: "COMPLETED",
        visualPlan: built.plan,
        completedAt,
        updatedAt: completedAt,
        durationSec: built.durationSec,
        partialReady: true,
        readySceneCount: built.plan.scenes.length,
        errorMessage: null,
        storagePath: null,
        videoUrl: null,
        model,
        location,
      },
      { merge: true },
    );

    console.info(
      `[visual] DONE jobId=${generationId} scenes=${built.plan.scenes.length} durationSec=${built.durationSec} totalMs=${Date.now() - jobStarted}`,
    );
    return { ok: true, status: "COMPLETED" };
  } catch (error) {
    const message = friendlyAiError(error);
    console.error(
      `[visual] FAIL jobId=${generationId} model=${model} location=${location} ms=${Date.now() - jobStarted}`,
      error,
    );
    await setStatus(generationId, "FAILED", {
      errorMessage: message,
      phase: "failed",
      model,
      location,
      rawError: error instanceof Error ? error.message : String(error),
    });
    try {
      await refundVideoCredits(String(generation.userId), generationId);
      await setStatus(generationId, "REFUNDED", {
        errorMessage: message,
        refundStatus: "REFUNDED",
      });
      return { ok: false, status: "REFUNDED", error: message };
    } catch (refundError) {
      console.error(`[visual] refund failed jobId=${generationId}`, refundError);
      return { ok: false, status: "FAILED", error: message };
    }
  } finally {
    clearTimeout(watchdog);
  }
}
