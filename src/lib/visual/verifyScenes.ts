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

function isEquation(scene: VisualScene): boolean {
  return (
    scene.visual.type === "equationSteps" ||
    scene.visual.type === "equation_steps"
  );
}

function equationSteps(scene: VisualScene) {
  if (
    scene.visual.type === "equationSteps" ||
    scene.visual.type === "equation_steps"
  ) {
    return scene.visual.steps;
  }
  return [];
}

function validateEquationScene(scene: VisualScene): string | null {
  if (!isEquation(scene)) return null;
  const steps = equationSteps(scene);
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1]!;
    const next = steps[i]!;
    if (!stepsAlgebraicallyEqual(prev.latex, next.latex)) {
      return `Step ${i} is not algebraically equivalent to step ${i - 1}: "${prev.latex}" → "${next.latex}"`;
    }
  }
  return null;
}

function isKey(scene: VisualScene): boolean {
  return (
    scene.visual.type === "keyIdea" ||
    scene.visual.type === "key_point"
  );
}

export async function verifyAndRepairVisualPlan(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): Promise<VisualLessonPlan> {
  const scenes: VisualScene[] = [];

  for (const scene of plan.scenes) {
    if (!isEquation(scene)) {
      scenes.push(scene);
      continue;
    }

    let current = scene;
    let failure = validateEquationScene(current);
    if (failure) {
      const repaired = await repairEquationScene(current, failure, lesson);
      if (repaired && isEquation(repaired)) {
        current = repaired;
        failure = validateEquationScene(current);
      }
    }

    if (failure || !isEquation(current)) {
      continue;
    }

    scenes.push(current);
  }

  const hasQuiz = scenes.some((s) => s.visual.type === "quiz");
  const hasKey = scenes.some(isKey);
  if (!hasKey) {
    scenes.push({
      narration:
        lesson.language === "ur"
          ? "چلو اہم بات یاد رکھتے ہیں۔"
          : "Let's lock in the big idea.",
      title: "Key idea",
      onScreen: "Remember this",
      beats: [],
      visual: {
        type: "keyIdea",
        text: lesson.finalAnswer.slice(0, 100),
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
      title: "Quick check",
      onScreen: "Quiz",
      beats: [],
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

  const quizIndex = scenes.findIndex((s) => s.visual.type === "quiz");
  const insertAt = quizIndex >= 0 ? quizIndex : scenes.length;
  let sectionPad = 0;
  while (scenes.length < 6 && sectionPad < (lesson.sections || []).length) {
    const section = lesson.sections[sectionPad]!;
    sectionPad += 1;
    scenes.splice(insertAt + sectionPad - 1, 0, {
      narration:
        lesson.language === "ur"
          ? `اب ${section.heading} دیکھتے ہیں۔`
          : `Next, let's cover ${section.heading}.`,
      title: section.heading.slice(0, 40),
      onScreen: section.heading.slice(0, 40),
      beats: [],
      visual: {
        type: "keyIdea",
        text: `${section.heading}`.slice(0, 80),
        emoji: "📘",
      },
    });
  }

  if (scenes.length < 3) {
    throw new Error("Visual lesson lost too many scenes during verification.");
  }

  if (scenes.length > 12) {
    const quiz = scenes.filter((s) => s.visual.type === "quiz").slice(-1);
    const body = scenes
      .filter((s) => s.visual.type !== "quiz")
      .slice(0, 12 - quiz.length);
    scenes.length = 0;
    scenes.push(...body, ...quiz);
  }

  const lastEq = [...scenes].reverse().find(isEquation);
  const steps = lastEq ? equationSteps(lastEq) : [];
  const answerChecked = lastEq
    ? matchesFinalAnswer(
        steps[steps.length - 1]?.latex || "",
        lesson.finalAnswer,
      )
    : true;

  return {
    ...plan,
    scenes,
    answerChecked,
  };
}
