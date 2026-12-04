import { getAdminDb } from "@/lib/firebase/admin";
import {
  refundVideoCredits,
  getUserProfile,
  chargeVideoCredits,
  VIDEO_CREDIT_COST,
} from "@/lib/credits/credits";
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
    if (stuckMs < 45_000 && generation.status !== "QUEUED") {
      console.info(
        `[visual] SKIP in-flight jobId=${generationId} status=${generation.status}`,
      );
      return { ok: true, status: String(generation.status) };
    }
  }

  let maxPct = Math.max(0, Number(generation.progressPct) || 0);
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
            "Visual lesson timed out while planning. Tap Retry (free).",
          phase: "watchdog",
          progressPct: Math.min(maxPct, 95),
          progressLabel: "Failed",
          model,
          location,
        });
        // Only refund if we had already charged
        if (Number(snap.data()?.creditsCharged) > 0) {
          await refundVideoCredits(String(generation.userId), generationId);
          await setStatus(generationId, "REFUNDED", {
            refundStatus: "REFUNDED",
            errorMessage:
              "Visual lesson timed out while planning. Credits refunded — tap Retry (free).",
          });
        }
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
      errorMessage: null,
      progressPct: Math.max(maxPct, 2),
      progressLabel: "Starting",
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

    const built = await buildVisualLesson({
      lesson,
      userId: String(generation.userId),
      lessonId: String(generation.lessonId),
      generationId,
      learnerContext,
      onPhase: async (phase) => {
        const now = Date.now();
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
          errorMessage: null,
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
            errorMessage: null,
          },
          { merge: true },
        );
      },
      onProgress: async (pct, label) => {
        const next = Math.max(maxPct, Math.min(99, Math.round(pct)));
        maxPct = next;
        await genRef.set(
          {
            progressPct: next,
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

    if (built.plan.scenes.length < 3) {
      throw new Error(
        `Visual lesson needs at least 3 scenes (got ${built.plan.scenes.length}).`,
      );
    }

    // Charge only when Ready — skip for free retries
    const freeRetry = Boolean(generation.freeRetry);
    const alreadyCharged = Number(generation.creditsCharged) > 0;
    if (!freeRetry && !alreadyCharged) {
      try {
        await chargeVideoCredits(
          String(generation.userId),
          generationId,
          String(generation.lessonId),
        );
        await genRef.set(
          {
            creditsCharged: VIDEO_CREDIT_COST,
            chargePending: false,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      } catch (chargeErr) {
        console.error(`[visual] charge-on-ready failed jobId=${generationId}`, chargeErr);
        throw new Error(
          chargeErr instanceof Error && chargeErr.message === "INSUFFICIENT_CREDITS"
            ? "Not enough credits to unlock this visual lesson."
            : "Could not charge credits for the visual lesson.",
        );
      }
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
        progressPct: 100,
        progressLabel: "Ready",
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
      progressPct: Math.min(maxPct, 95),
      progressLabel: "Failed — tap Retry",
      rawError: error instanceof Error ? error.message : String(error),
    });
    try {
      const snap = await genRef.get();
      const charged = Number(snap.data()?.creditsCharged) > 0;
      if (charged) {
        await refundVideoCredits(String(generation.userId), generationId);
        await setStatus(generationId, "REFUNDED", {
          errorMessage: `${message} Credits refunded — tap Retry (free).`,
          refundStatus: "REFUNDED",
          progressLabel: "Failed — tap Retry",
        });
        return { ok: false, status: "REFUNDED", error: message };
      }
      return { ok: false, status: "FAILED", error: message };
    } catch (refundError) {
      console.error(`[visual] refund failed jobId=${generationId}`, refundError);
      return { ok: false, status: "FAILED", error: message };
    }
  } finally {
    clearTimeout(watchdog);
  }
}
