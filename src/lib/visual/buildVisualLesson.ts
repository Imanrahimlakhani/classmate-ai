import type { LessonContent } from "@/lib/schemas/lesson";
import type { VisualLessonPlan, VisualScene } from "@/lib/schemas/visualLesson";
import { planVisualLesson } from "@/lib/visual/planAgent";
import { verifyAndRepairVisualPlan } from "@/lib/visual/verifyScenes";
import { enrichVisualPlan } from "@/lib/visual/enrichPlan";
import {
  estimateSpeechDurationSec,
  synthesizeSpeech,
} from "@/lib/video/tts";
import { uploadBuffer } from "@/lib/storage/gcs";
import { friendlyAiError } from "@/lib/ai/model";
import type { PreferredLanguage } from "@/lib/types";
import { withTimeout } from "@/lib/utils/withTimeout";

export type VisualBuildPhase =
  | "QUEUED"
  | "PLANNING"
  | "VERIFYING"
  | "VOICING"
  | "RECORDING"
  | "COMPLETED";

const PLAN_TIMEOUT_MS = 55_000;
const VOICE_TIMEOUT_MS = 60_000;
const TOTAL_TIMEOUT_MS = 4 * 60_000;
const VOICE_CONCURRENCY = 4;

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!, i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return results;
}

export async function buildVisualLesson(input: {
  lesson: LessonContent;
  userId: string;
  lessonId: string;
  generationId: string;
  learnerContext?: string;
  onPhase?: (phase: VisualBuildPhase) => Promise<void> | void;
  onPartialPlan?: (
    plan: VisualLessonPlan,
    readySceneCount: number,
  ) => Promise<void> | void;
  onProgress?: (pct: number, label: string) => Promise<void> | void;
}): Promise<{ plan: VisualLessonPlan; durationSec: number }> {
  const language = (
    input.lesson.language === "ur" ? "ur" : "en"
  ) as PreferredLanguage;

  const started = Date.now();
  const assertBudget = (label: string) => {
    if (Date.now() - started > TOTAL_TIMEOUT_MS) {
      throw new Error(`${label}: visual lesson exceeded 4 minute budget`);
    }
  };

  const jobId = input.generationId;
  const phaseStart = (phase: string) => {
    console.info(`[visual:build] START phase=${phase} jobId=${jobId}`);
    return Date.now();
  };
  const phaseEnd = (phase: string, t0: number, extra = "") => {
    console.info(
      `[visual:build] END phase=${phase} jobId=${jobId} ms=${Date.now() - t0}${extra ? ` ${extra}` : ""}`,
    );
  };

  try {
    let t0 = phaseStart("PLANNING");
    await input.onPhase?.("PLANNING");
    await input.onProgress?.(5, "Planning scenes");
    assertBudget("planning");
    const drafted = await withTimeout(
      planVisualLesson(input.lesson, input.learnerContext),
      PLAN_TIMEOUT_MS,
      "Planning scenes",
    );
    phaseEnd("PLANNING", t0, `scenes=${drafted.scenes.length}`);
    await input.onProgress?.(25, "Plan ready");

    t0 = phaseStart("VERIFYING");
    await input.onPhase?.("VERIFYING");
    assertBudget("verifying");
    const repaired = await withTimeout(
      verifyAndRepairVisualPlan(drafted, input.lesson),
      40_000,
      "Verifying scenes",
    );
    const verified = enrichVisualPlan(repaired, input.lesson);
    phaseEnd("VERIFYING", t0, `scenes=${verified.scenes.length}`);
    await input.onProgress?.(35, "Verified");

    t0 = phaseStart("VOICING");
    await input.onPhase?.("VOICING");
    await input.onPhase?.("RECORDING");

    const voiced: Array<VisualScene | null> = new Array(
      verified.scenes.length,
    ).fill(null);

    const voiceOne = async (scene: VisualScene, i: number) => {
      assertBudget(`voicing scene ${i + 1}`);
      const sceneT0 = Date.now();
      console.info(
        `[visual:build] VOICE scene=${i + 1}/${verified.scenes.length} jobId=${jobId}`,
      );
      const audio = await withTimeout(
        synthesizeSpeech(scene.narration, language),
        VOICE_TIMEOUT_MS,
        `Recording voice for scene ${i + 1}`,
      );
      const storagePath = `visual-lessons/${input.userId}/${input.lessonId}/${input.generationId}/scene-${i}.mp3`;
      const gsUri = await uploadBuffer(audio, storagePath, "audio/mpeg");
      const durationSec =
        estimateSpeechDurationSec(scene.narration, language) ||
        Math.max(2, audio.length / 16000);
      const ready: VisualScene = {
        ...scene,
        audioStoragePath: gsUri,
        durationSec,
      };
      voiced[i] = ready;
      console.info(
        `[visual:build] VOICE ok scene=${i + 1} jobId=${jobId} ms=${Date.now() - sceneT0}`,
      );
      return ready;
    };

    // Voice scene 1 first so playback can start <20s, then parallelize the rest.
    const first = await voiceOne(verified.scenes[0]!, 0);
    await input.onProgress?.(45, "Scene 1 ready");
    if (input.onPartialPlan) {
      await input.onPartialPlan(
        { ...verified, language, scenes: [first] },
        1,
      );
    }

    const rest = verified.scenes.slice(1);
    let completed = 1;
    await mapPool(rest, VOICE_CONCURRENCY, async (scene, offset) => {
      const i = offset + 1;
      const ready = await voiceOne(scene, i);
      completed += 1;
      const pct = 45 + Math.round((completed / verified.scenes.length) * 50);
      await input.onProgress?.(pct, `Voicing ${completed}/${verified.scenes.length}`);
      // Publish contiguous prefix so player can keep going.
      const prefix: VisualScene[] = [];
      for (let j = 0; j < voiced.length; j++) {
        if (!voiced[j]) break;
        prefix.push(voiced[j]!);
      }
      if (input.onPartialPlan && prefix.length) {
        await input.onPartialPlan(
          { ...verified, language, scenes: prefix },
          prefix.length,
        );
      }
      return ready;
    });

    const scenes = voiced.filter(Boolean) as VisualScene[];
    const totalDuration = scenes.reduce(
      (sum, s) => sum + (s.durationSec || 0),
      0,
    );
    phaseEnd(
      "VOICING",
      t0,
      `scenes=${scenes.length} durationSec=${totalDuration}`,
    );
    await input.onProgress?.(100, "Ready");
    await input.onPhase?.("COMPLETED");

    return {
      plan: { ...verified, language, scenes },
      durationSec: totalDuration,
    };
  } catch (err) {
    console.error(`[visual:build] FAIL jobId=${jobId}`, err);
    throw new Error(friendlyAiError(err));
  }
}
