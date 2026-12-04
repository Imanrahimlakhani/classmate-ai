import type { LessonContent } from "@/lib/schemas/lesson";
import type { VisualLessonPlan, VisualScene } from "@/lib/schemas/visualLesson";

export type PlanValidationIssue = {
  code: string;
  message: string;
  sceneIndex?: number;
};

function subjectBucket(lesson: LessonContent): "accounting" | "math" | "science" | "other" {
  const blob = `${lesson.subject} ${lesson.topic} ${lesson.extractedQuestion || ""}`.toLowerCase();
  if (/account|partner|journal|ledger|debit|credit|trial balance|appropriation/.test(blob)) {
    return "accounting";
  }
  if (/photo|chloro|cell|biology|chemistry|physics|circuit|force|energy|plant/.test(blob)) {
    return "science";
  }
  if (/math|algebra|equation|solve|calculus|geometry|trig/.test(blob)) {
    return "math";
  }
  return "other";
}

function sceneType(scene: VisualScene): string {
  return scene.visual.type;
}

function extractLessonNumbers(lesson: LessonContent): Set<string> {
  const text = [
    lesson.finalAnswer,
    ...(lesson.solutionSteps || []).map(
      (s) => `${s.action} ${s.explanation} ${s.formula || ""}`,
    ),
    ...(lesson.sections || []).map((s) => s.body),
  ].join(" ");
  const nums = text.match(/-?\d+(?:,\d{3})*(?:\.\d+)?/g) || [];
  return new Set(
    nums.map((n) => n.replace(/,/g, "")).filter((n) => n.length <= 12),
  );
}

function sceneNumbers(scene: VisualScene): string[] {
  const raw = JSON.stringify(scene.visual);
  const nums = raw.match(/-?\d+(?:,\d{3})*(?:\.\d+)?/g) || [];
  return nums.map((n) => n.replace(/,/g, ""));
}

/** Soft check: at least half of scene numbers appear in the verified lesson. */
function numbersMostlyMatch(
  scene: VisualScene,
  allowed: Set<string>,
): boolean {
  const nums = sceneNumbers(scene).filter((n) => Number(n) > 9); // ignore tiny indices
  if (!nums.length) return true;
  const hits = nums.filter((n) => allowed.has(n)).length;
  return hits / nums.length >= 0.4;
}

export function validateVisualPlan(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): PlanValidationIssue[] {
  const issues: PlanValidationIssue[] = [];
  const bucket = subjectBucket(lesson);
  const allowed = extractLessonNumbers(lesson);
  const types = new Set(plan.scenes.map(sceneType));

  for (let i = 0; i < plan.scenes.length; i++) {
    const scene = plan.scenes[i]!;
    if (!scene.visual?.type) {
      issues.push({
        code: "missing_template",
        message: `Scene ${i + 1} missing visual template`,
        sceneIndex: i,
      });
    }
    const onScreen = (scene.onScreen || scene.title || "").trim();
    if (onScreen.split(/\s+/).filter(Boolean).length > 14) {
      issues.push({
        code: "onscreen_too_long",
        message: `Scene ${i + 1} on-screen text too long`,
        sceneIndex: i,
      });
    }
    if (
      ["calcTable", "journalEntry", "splitBar", "equationSteps"].includes(
        scene.visual.type,
      ) &&
      !numbersMostlyMatch(scene, allowed) &&
      allowed.size > 0
    ) {
      issues.push({
        code: "number_mismatch",
        message: `Scene ${i + 1} (${scene.visual.type}) numbers look unverified`,
        sceneIndex: i,
      });
    }
  }

  if (bucket === "accounting") {
    if (![...types].some((t) => t === "journalEntry")) {
      issues.push({
        code: "need_journal",
        message: "Accounting lessons need a journalEntry scene",
      });
    }
    if (![...types].some((t) => t === "calcTable")) {
      issues.push({
        code: "need_calc_table",
        message: "Accounting lessons need a calcTable scene",
      });
    }
  }

  if (bucket === "math") {
    if (
      ![...types].some(
        (t) => t === "equationSteps" || t === "equation_steps",
      )
    ) {
      issues.push({
        code: "need_equation",
        message: "Math lessons need equationSteps",
      });
    }
    if (/linear|equation|solve/i.test(`${lesson.topic} ${lesson.extractedQuestion}`)) {
      if (![...types].some((t) => t === "balanceScale")) {
        issues.push({
          code: "need_scale",
          message: "Linear equations should include balanceScale",
        });
      }
    }
  }

  if (bucket === "science") {
    if (
      ![...types].some(
        (t) => t === "processFlow" || t === "labeledDiagram" || t === "diagram",
      )
    ) {
      issues.push({
        code: "need_diagram",
        message: "Science lessons need processFlow or labeledDiagram",
      });
    }
  }

  const last = plan.scenes[plan.scenes.length - 1];
  if (last && last.visual.type !== "quiz") {
    issues.push({
      code: "quiz_last",
      message: "Last scene should be a quiz",
    });
  }

  return issues;
}

export function filterMismatchedNumberScenes(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): VisualLessonPlan {
  const allowed = extractLessonNumbers(lesson);
  if (allowed.size < 3) return plan;
  const scenes = plan.scenes.filter((scene) => {
    if (
      !["calcTable", "journalEntry", "splitBar", "pieSplit"].includes(
        scene.visual.type,
      )
    ) {
      return true;
    }
    return numbersMostlyMatch(scene, allowed);
  });
  if (scenes.length < 3) return plan;
  return { ...plan, scenes };
}
