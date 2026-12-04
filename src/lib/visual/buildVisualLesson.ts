import type { LessonContent } from "@/lib/schemas/lesson";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { planVisualLesson } from "@/lib/visual/planAgent";
import { verifyAndRepairVisualPlan } from "@/lib/visual/verifyScenes";
import {
  estimateSpeechDurationSec,
  synthesizeSpeech,
} from "@/lib/video/tts";
import { uploadBuffer } from "@/lib/storage/gcs";
import { friendlyAiError } from "@/lib/ai/model";
import type { PreferredLanguage } from "@/lib/types";

export type VisualBuildPhase =
  | "QUEUED"
  | "PLANNING"
  | "VERIFYING"
  | "VOICING"
  | "RECORDING"
  | "COMPLETED";

const PLAN_TIMEOUT_MS = 60_000;
const VOICE_TIMEOUT_MS = 90_000;
const TOTAL_TIMEOUT_MS = 4 * 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)),
      ms,
    );
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      },
    );
  });
}

export async function buildVisualLesson(input: {
  lesson: LessonContent;
  userId: string;
  lessonId: string;
  generationId: string;
  learnerContext?: string;
  onPhase?: (phase: VisualBuildPhase) => Promise<void> | void;
  /** Called after each scene is voiced so the client can start early. */
  onPartialPlan?: (plan: VisualLessonPlan, readySceneCount: number) => Promise<void> | void;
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
    const t = Date.now();
    console.info(`[visual:build] START phase=${phase} jobId=${jobId}`);
    return t;
  };
  const phaseEnd = (phase: string, t0: number, extra = "") => {
    console.info(
      `[visual:build] END phase=${phase} jobId=${jobId} ms=${Date.now() - t0}${extra ? ` ${extra}` : ""}`,
    );
  };

  try {
    let t0 = phaseStart("PLANNING");
    await input.onPhase?.("PLANNING");
    assertBudget("planning");
    const drafted = await withTimeout(
      planVisualLesson(input.lesson, input.learnerContext),
      PLAN_TIMEOUT_MS,
      "Planning scenes",
    );
    phaseEnd("PLANNING", t0, `scenes=${drafted.scenes.length}`);

    t0 = phaseStart("VERIFYING");
    await input.onPhase?.("VERIFYING");
    assertBudget("verifying");
    const verified = await withTimeout(
      verifyAndRepairVisualPlan(drafted, input.lesson),
      45_000,
      "Verifying scenes",
    );
    phaseEnd("VERIFYING", t0, `scenes=${verified.scenes.length}`);

    t0 = phaseStart("VOICING");
    await input.onPhase?.("VOICING");
    await input.onPhase?.("RECORDING");
    let totalDuration = 0;
    const scenes = [];

    for (let i = 0; i < verified.scenes.length; i++) {
      assertBudget(`voicing scene ${i + 1}`);
      const scene = verified.scenes[i]!;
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
      totalDuration += durationSec;
      scenes.push({
        ...scene,
        audioStoragePath: gsUri,
        durationSec,
      });
      console.info(
        `[visual:build] VOICE ok scene=${i + 1} jobId=${jobId} ms=${Date.now() - sceneT0}`,
      );

      // Publish every scene so the player can start as soon as scene 1 is ready.
      if (input.onPartialPlan) {
        await input.onPartialPlan(
          {
            ...verified,
            language,
            scenes: [...scenes],
          },
          scenes.length,
        );
      }
    }
    phaseEnd("VOICING", t0, `scenes=${scenes.length} durationSec=${totalDuration}`);

    await input.onPhase?.("COMPLETED");
    return {
      plan: {
        ...verified,
        language,
        scenes,
      },
      durationSec: totalDuration,
    };
  } catch (err) {
    console.error(`[visual:build] FAIL jobId=${jobId}`, err);
    throw new Error(friendlyAiError(err));
  }
}
