import type { LessonContent } from "@/lib/schemas/lesson";
import type { VisualLessonPlan, VisualScene } from "@/lib/schemas/visualLesson";
import { ICON_KEYS } from "@/lib/visual/iconLabels";

export type SubjectBucket = "accounting" | "math" | "science" | "other";

const ACCOUNTING_BANNED_FOR_OTHER =
  /\b(ledger|journal|debit|credit|audit|capital|reconcil|balance\s*sheet|appropriation|trial\s*balance)\b/i;

export function subjectBucket(lesson: LessonContent): SubjectBucket {
  const blob = `${lesson.subject} ${lesson.topic} ${lesson.extractedQuestion || ""}`.toLowerCase();
  if (/account|partner|journal|ledger|debit|credit|trial balance|appropriation/.test(blob)) {
    return "accounting";
  }
  if (/photo|chloro|cell|biology|chemistry|physics|circuit|force|energy|plant|science/.test(blob)) {
    return "science";
  }
  if (/math|algebra|equation|solve|calculus|geometry|trig|linear/.test(blob)) {
    return "math";
  }
  return "other";
}

export function sceneTextBlob(scene: VisualScene): string {
  return [
    scene.title,
    scene.onScreen,
    scene.narration,
    JSON.stringify(scene.visual),
  ]
    .filter(Boolean)
    .join(" ");
}

/** Reject cross-subject accounting metaphors and leaked icon keys. */
export function sceneViolatesSubjectRules(
  scene: VisualScene,
  bucket: SubjectBucket,
): string | null {
  const title = String(scene.title || "").trim().toLowerCase();
  if (ICON_KEYS.has(title) || title === "scale" || title === "ledger") {
    return `title looks like an icon key (${scene.title})`;
  }
  const on = String(scene.onScreen || "").trim().toLowerCase();
  if (ICON_KEYS.has(on)) {
    return `onScreen looks like an icon key (${scene.onScreen})`;
  }

  if (bucket === "accounting") return null;

  const blob = sceneTextBlob(scene);
  if (ACCOUNTING_BANNED_FOR_OTHER.test(blob)) {
    const m = blob.match(ACCOUNTING_BANNED_FOR_OTHER);
    return `banned accounting word for ${bucket}: ${m?.[0] || "?"}`;
  }
  // Math should not use "balance sheet" framing
  if (bucket === "math" && /balance\s*sheet/i.test(blob)) {
    return "math scene used balance sheet metaphor";
  }
  return null;
}

export function filterBannedSubjectScenes(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): VisualLessonPlan {
  const bucket = subjectBucket(lesson);
  const scenes = plan.scenes.filter((s) => !sceneViolatesSubjectRules(s, bucket));
  if (scenes.length === plan.scenes.length) return plan;
  console.warn(
    `[visual:subject] dropped ${plan.scenes.length - scenes.length} banned scenes for ${bucket}`,
  );
  return { ...plan, scenes };
}

export function plannerSubjectBlock(lesson: LessonContent): string {
  const bucket = subjectBucket(lesson);
  if (bucket === "accounting") {
    return `SUBJECT=accounting. Use journalEntry, calcTable, splitBar. Colors Ali=#0284c7 Bilal=#f43f5e.`;
  }
  if (bucket === "math") {
    return `SUBJECT=math. MUST use balanceScale + equationSteps + final keyIdea with the answer big on screen (e.g. x = 1). BANNED words unless quoted from the question: ledger, journal, debit, credit, audit, capital, reconcile, balance sheet. Do NOT frame algebra as accounting. Student interests = at most ONE light example sentence.`;
  }
  if (bucket === "science") {
    return `SUBJECT=science. MUST use processFlow or labeledDiagram. BANNED: ledger, journal, debit, credit, audit, capital, reconcile, balance sheet, department (accounting sense). Never use accounting metaphors for biology/chemistry. Student interests = at most ONE light analogy.`;
  }
  return `SUBJECT=general. Avoid accounting vocabulary unless the question is about accounting.`;
}
