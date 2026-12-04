export type LessonListStatus =
  | "in_progress"
  | "mastered"
  | "needs_review"
  | "saved";

export type LessonMode = "answer" | "guide" | "explain" | "visual";

/**
 * Build a proper 3–6 word title. Never slice mid-sentence / mid-word.
 * Prefer topic / subject; only fall back to a cleaned question phrase.
 */
export function deriveLessonTitle(doc: {
  title?: string | null;
  topic?: string | null;
  subject?: string | null;
  extractedQuestion?: string | null;
  originalQuestion?: string | null;
}): string {
  const titled = cleanTitleCandidate(doc.title);
  if (titled) return titled;

  const topic = cleanTitleCandidate(doc.topic);
  if (topic) return topic;

  const subject = (doc.subject || "").trim();
  if (topic && subject) {
    const combo = `${subject}: ${topic}`;
    if (wordCount(combo) <= 8) return combo;
  }

  const fromQuestion = titleFromQuestion(
    doc.extractedQuestion || doc.originalQuestion || "",
    subject,
  );
  return fromQuestion || "Lesson";
}

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function cleanTitleCandidate(raw?: string | null): string | null {
  const t = (raw || "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (/\?$/.test(t)) return null;
  // Reject long pasted questions
  if (t.length > 56 || wordCount(t) > 8) return null;
  // Reject mid-cut leftovers ending with conjunctions / articles
  if (/\b(and|or|the|a|an|of|to|for|with|in|on|sharing)$/i.test(t)) return null;
  return capitalizeTitle(t);
}

function titleFromQuestion(question: string, subject?: string): string {
  const q = question.replace(/\s+/g, " ").trim();
  if (!q) return subject ? `${subject} practice` : "Lesson";

  // Known topic patterns → crisp titles
  if (/partner|profit.?shar|interest on capital|partnership/i.test(q)) {
    return "Partnership profit sharing";
  }
  if (/2x\s*-\s*5\s*=\s*-?x|solve.*equation|linear equation/i.test(q)) {
    return "Solve linear equation";
  }
  if (/accelerat|velocity|m\/s|distance.*time|kinematics/i.test(q)) {
    return "Motion velocity and distance";
  }
  if (/photosynthesis/i.test(q)) return "Photosynthesis explained";
  if (/photosynth/i.test(q)) return "Photosynthesis basics";

  let cleaned = q
    .replace(
      /^(solve|find|calculate|compute|explain|describe|what is|what are|how do|how does|record|determine)\s+/i,
      "",
    )
    .replace(/[.?!].*$/, "")
    .replace(/,.*/, "")
    .trim();

  // Drop leading names-heavy openers that become "Ali and Bilal are…"
  cleaned = cleaned.replace(
    /^[A-Z][a-z]+(?:\s+and\s+[A-Z][a-z]+)?\s+(?:are|is|were|was)\s+/i,
    "",
  );

  const stop = new Set([
    "a",
    "an",
    "the",
    "and",
    "or",
    "of",
    "to",
    "for",
    "with",
    "in",
    "on",
    "at",
    "by",
    "from",
    "as",
    "is",
    "are",
    "was",
    "were",
  ]);

  const words = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9$%/^-]/g, ""))
    .filter(Boolean);

  // Prefer 3–6 content words; never end on a stop word
  const picked: string[] = [];
  for (const w of words) {
    if (picked.length >= 6) break;
    if (picked.length >= 3 && stop.has(w.toLowerCase())) break;
    picked.push(w);
  }
  while (picked.length && stop.has(picked[picked.length - 1]!.toLowerCase())) {
    picked.pop();
  }
  if (picked.length < 2 && subject) {
    return capitalizeTitle(`${subject} practice`);
  }
  if (picked.length < 2) return "Lesson practice";

  // Clamp to 3–6 words when we have enough
  const final =
    picked.length > 6 ? picked.slice(0, 6) : picked.length >= 3 ? picked : picked;
  return capitalizeTitle(final.join(" "));
}

function capitalizeTitle(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => {
      if (/^[A-Z0-9]+$/.test(w)) return w;
      if (w.length <= 2 && /^(of|to|in|on|or|a|an)$/i.test(w)) {
        return w.toLowerCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export function deriveLessonSummary(doc: {
  summary?: string | null;
  explanationIntroduction?: string | null;
  sections?: Array<{ body?: string }> | null;
  extractedQuestion?: string | null;
}): string {
  if (doc.summary?.trim()) return doc.summary.trim().slice(0, 160);
  if (doc.explanationIntroduction?.trim()) {
    return doc.explanationIntroduction.trim().slice(0, 160);
  }
  const first = doc.sections?.[0]?.body?.trim();
  if (first) return first.slice(0, 160);
  return (doc.extractedQuestion || "").trim().slice(0, 160);
}

export function deriveLessonStatus(doc: {
  status?: string | null;
  saved?: boolean | null;
  mastery?: { status?: string } | null;
  guideState?: { currentStepIndex?: number; steps?: unknown[] } | null;
  mode?: string | null;
}): LessonListStatus {
  if (doc.status === "mastered" || doc.mastery?.status === "mastered") {
    return "mastered";
  }
  if (doc.status === "needs_review" || doc.mastery?.status === "needs_review") {
    return "needs_review";
  }
  if (doc.status === "saved" || doc.saved) {
    return "saved";
  }
  if (doc.mode === "guide" && doc.guideState) {
    const total = doc.guideState.steps?.length ?? 0;
    const idx = doc.guideState.currentStepIndex ?? 0;
    if (total > 0 && idx >= total) return "mastered";
  }
  return "in_progress";
}

// re-export helpers used below — keep file self-contained for prior imports
function deriveVerified(doc: { verificationStatus?: string | null; verified?: boolean }): boolean {
  if (typeof doc.verified === "boolean") return doc.verified;
  return (
    doc.verificationStatus === "VERIFIED" ||
    doc.verificationStatus === "PARTIALLY_VERIFIED"
  );
}

function deriveMasteryScore(doc: {
  masteryScore?: number | null;
  mastery?: { score?: number } | null;
}): number {
  if (typeof doc.masteryScore === "number") return doc.masteryScore;
  if (typeof doc.mastery?.score === "number") return doc.mastery.score;
  return 0.5;
}

export function buildLessonListMeta(doc: Record<string, unknown>) {
  const mode = (doc.mode as string) || "explain";
  const explanationMode = doc.explanationMode as string | undefined;
  const resolvedMode: LessonMode =
    explanationMode === "video" || doc.hasVisual
      ? "visual"
      : mode === "answer"
        ? "answer"
        : mode === "guide"
          ? "guide"
          : "explain";

  return {
    title: deriveLessonTitle(doc as never),
    summary: deriveLessonSummary(doc as never),
    status: deriveLessonStatus(doc as never),
    verified: deriveVerified(doc as never),
    masteryScore: deriveMasteryScore(doc as never),
    mode: resolvedMode,
    thumbnail: (doc.thumbnail as string | null | undefined) ?? null,
    saved: Boolean(doc.saved),
    uid: (doc.uid as string) || (doc.userId as string) || "",
    subject: String(doc.subject || "General"),
    topic: String(doc.topic || ""),
  };
}

/** Fields written on create so My Learning can list immediately. */
export function lessonShellFields(input: {
  uid: string;
  lesson: {
    subject?: string;
    topic?: string;
    extractedQuestion?: string;
    originalQuestion?: string;
    verificationStatus?: string;
  };
  mode: "answer" | "guide" | "explain";
  explanationMode?: string;
  now: string;
}) {
  const title = deriveLessonTitle({
    topic: input.lesson.topic,
    subject: input.lesson.subject,
    extractedQuestion: input.lesson.extractedQuestion,
    originalQuestion: input.lesson.originalQuestion,
  });
  return {
    userId: input.uid,
    uid: input.uid,
    title,
    summary: deriveLessonSummary(input.lesson as never),
    subject: input.lesson.subject || "General",
    topic: input.lesson.topic || "",
    mode: input.mode,
    explanationMode:
      input.explanationMode === "video" ? "video" : "written",
    status: "in_progress" as const,
    verified:
      input.lesson.verificationStatus === "VERIFIED" ||
      input.lesson.verificationStatus === "PARTIALLY_VERIFIED",
    updatedAt: input.now,
  };
}
