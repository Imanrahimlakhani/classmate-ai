import type { LessonContent } from "@/lib/schemas/lesson";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { planVisualLesson } from "@/lib/visual/planAgent";
import { verifyAndRepairVisualPlan } from "@/lib/visual/verifyScenes";
import {
  estimateSpeechDurationSec,
  synthesizeSpeech,
} from "@/lib/video/tts";
import { uploadBuffer } from "@/lib/storage/gcs";
import type { PreferredLanguage } from "@/lib/types";

export type VisualBuildPhase =
  | "PLANNING"
  | "VERIFYING"
  | "RECORDING"
  | "COMPLETED";

export async function buildVisualLesson(input: {
  lesson: LessonContent;
  userId: string;
  lessonId: string;
  generationId: string;
  learnerContext?: string;
  onPhase?: (phase: VisualBuildPhase) => Promise<void> | void;
}): Promise<{ plan: VisualLessonPlan; durationSec: number }> {
  const language = (
    input.lesson.language === "ur" ? "ur" : "en"
  ) as PreferredLanguage;

  await input.onPhase?.("PLANNING");
  const drafted = await planVisualLesson(input.lesson, input.learnerContext);

  await input.onPhase?.("VERIFYING");
  const verified = await verifyAndRepairVisualPlan(drafted, input.lesson);

  await input.onPhase?.("RECORDING");
  let totalDuration = 0;
  const scenes = [];

  for (let i = 0; i < verified.scenes.length; i++) {
    const scene = verified.scenes[i]!;
    const audio = await synthesizeSpeech(scene.narration, language);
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
  }

  await input.onPhase?.("COMPLETED");
  return {
    plan: {
      ...verified,
      language,
      scenes,
    },
    durationSec: totalDuration,
  };
}
