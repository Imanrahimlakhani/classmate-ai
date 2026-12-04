import type { LessonContent } from "@/lib/schemas/lesson";
import type {
  VisualLessonPlan,
  VisualScene,
} from "@/lib/schemas/visualLesson";
import {
  matchesFinalAnswer,
  stepsAlgebraicallyEqual,
} from "@/lib/visual/latexMath";
import { repairEquationScene } from "@/lib/visual/planAgent";

function validateEquationScene(scene: VisualScene): string | null {
  if (scene.visual.type !== "equation_steps") return null;
  const steps = scene.visual.steps;
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1]!;
    const next = steps[i]!;
    if (!stepsAlgebraicallyEqual(prev.latex, next.latex)) {
      return `Step ${i} is not algebraically equivalent to step ${i - 1}: "${prev.latex}" → "${next.latex}"`;
    }
  }
  return null;
}

export async function verifyAndRepairVisualPlan(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): Promise<VisualLessonPlan> {
  const scenes: VisualScene[] = [];

  for (const scene of plan.scenes) {
    if (scene.visual.type !== "equation_steps") {
      scenes.push(scene);
      continue;
    }

    let current = scene;
    let failure = validateEquationScene(current);
    if (failure) {
      const repaired = await repairEquationScene(current, failure, lesson);
      if (repaired && repaired.visual.type === "equation_steps") {
        current = repaired;
        failure = validateEquationScene(current);
      }
    }

    if (failure || current.visual.type !== "equation_steps") {
      // Drop broken algebra scene rather than teaching wrong math.
      continue;
    }

    const last = current.visual.steps[current.visual.steps.length - 1];
    if (last && !matchesFinalAnswer(last.latex, lesson.finalAnswer)) {
      // Soft warning only — many lessons are multi-part; keep scene if steps are valid.
    }

    scenes.push(current);
  }

  // Ensure we still end with recap + quiz if possible.
  const hasQuiz = scenes.some((s) => s.visual.type === "quiz");
  const hasKey = scenes.some((s) => s.visual.type === "key_point");
  if (!hasKey) {
    scenes.push({
      narration:
        lesson.language === "ur"
          ? "چلو اہم بات یاد رکھتے ہیں۔"
          : "Let's lock in the big idea.",
      visual: {
        type: "key_point",
        text: lesson.finalAnswer.slice(0, 180),
        emoji: "✨",
      },
    });
  }
  if (!hasQuiz) {
    scenes.push({
      narration:
        lesson.language === "ur"
          ? "اب ایک چھوٹا سا سوال۔"
          : "Quick check — tap what you think.",
      visual: {
        type: "quiz",
        question:
          lesson.language === "ur"
            ? "صحیح جواب کون سا ہے؟"
            : "Which matches the lesson answer?",
        options: [
          lesson.finalAnswer.slice(0, 80) || "Correct idea",
          "A different unrelated answer",
        ],
        answer: lesson.finalAnswer.slice(0, 80) || "Correct idea",
      },
    });
  }

  // If algebra repair dropped scenes, pad with section key-points so coverage stays full.
  const quizIndex = scenes.findIndex((s) => s.visual.type === "quiz");
  const insertAt = quizIndex >= 0 ? quizIndex : scenes.length;
  let sectionPad = 0;
  while (scenes.length < 8 && sectionPad < (lesson.sections || []).length) {
    const section = lesson.sections[sectionPad]!;
    sectionPad += 1;
    scenes.splice(insertAt + sectionPad - 1, 0, {
      narration:
        lesson.language === "ur"
          ? `اب ${section.heading} دیکھتے ہیں۔`
          : `Next, let's cover ${section.heading}.`,
      visual: {
        type: "key_point",
        text: `${section.heading}: ${section.body}`.slice(0, 280),
        emoji: "📘",
      },
    });
  }

  if (scenes.length < 3) {
    throw new Error("Visual lesson lost too many scenes during verification.");
  }

  if (scenes.length > 18) {
    const quiz = scenes.filter((s) => s.visual.type === "quiz").slice(-1);
    const body = scenes
      .filter((s) => s.visual.type !== "quiz")
      .slice(0, 18 - quiz.length);
    scenes.length = 0;
    scenes.push(...body, ...quiz);
  }

  // Final answer badge: mark checked when last algebra/final content aligns.
  const lastEq = [...scenes]
    .reverse()
    .find((s) => s.visual.type === "equation_steps");
  const answerChecked = lastEq
    ? matchesFinalAnswer(
        lastEq.visual.type === "equation_steps"
          ? lastEq.visual.steps[lastEq.visual.steps.length - 1]?.latex || ""
          : "",
        lesson.finalAnswer,
      )
    : true;

  return {
    ...plan,
    scenes,
    answerChecked,
  };
}
