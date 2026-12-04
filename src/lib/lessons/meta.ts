export type LessonListStatus =
  | "in_progress"
  | "mastered"
  | "needs_review"
  | "saved";

export type LessonMode = "answer" | "guide" | "explain" | "visual";

/** Prefer a short 3–6 word title — never paste the full question as H1. */
export function deriveLessonTitle(doc: {
  title?: string | null;
  topic?: string | null;
  subject?: string | null;
  extractedQuestion?: string | null;
  originalQuestion?: string | null;
}): string {
  const titled = doc.title?.trim();
  if (titled && titled.length <= 48 && !/\?$/.test(titled)) {
    return titled;
  }

  const topic = doc.topic?.trim();
  if (topic && topic.length <= 48) {
    return topic;
  }

  const subject = doc.subject?.trim();
  if (topic && subject) {
    const combo = `${subject}: ${topic}`;
    if (combo.length <= 56) return combo;
  }

  const q = (doc.extractedQuestion || doc.originalQuestion || "").trim();
  if (!q) return "Untitled lesson";

  // Turn a long question into a short label
  const cleaned = q
    .replace(/\s+/g, " ")
    .replace(/^(solve|find|calculate|explain|what is|what are)\s+/i, "")
    .trim();
  const words = cleaned.split(/\s+/).slice(0, 6);
  let short = words.join(" ");
  if (short.length > 42) short = `${short.slice(0, 39)}…`;
  return short || "Lesson";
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
  mastery?: { status?: string } | null;
  guideState?: { currentStepIndex?: number; steps?: unknown[] } | null;
  mode?: string | null;
}): LessonListStatus {
  if (doc.status === "mastered" || doc.mastery?.status === "mastered") {
    return "mastered";
  }
  if (
    doc.status === "needs_review" ||
    doc.mastery?.status === "needs_review" ||
    doc.mastery?.status === "struggling"
  ) {
    return "needs_review";
  }
  if (doc.status === "saved") return "saved";
  if (doc.mode === "guide" && doc.guideState) {
    const total = doc.guideState.steps?.length ?? 0;
    const idx = doc.guideState.currentStepIndex ?? 0;
    if (total > 0 && idx < total - 1) return "in_progress";
  }
  return (doc.status as LessonListStatus) || "in_progress";
}

export function deriveVerified(doc: {
  verified?: boolean;
  verificationStatus?: string | null;
}): boolean {
  if (typeof doc.verified === "boolean") return doc.verified;
  return (
    doc.verificationStatus === "VERIFIED" ||
    doc.verificationStatus === "PARTIALLY_VERIFIED"
  );
}

export function deriveMasteryScore(doc: {
  masteryScore?: number | null;
  mastery?: { status?: string; currentCheck?: { score?: number } } | null;
}): number {
  if (typeof doc.masteryScore === "number") return doc.masteryScore;
  if (typeof doc.mastery?.currentCheck?.score === "number") {
    return doc.mastery.currentCheck.score;
  }
  if (doc.mastery?.status === "mastered") return 1;
  if (doc.mastery?.status === "needs_review") return 0.35;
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
    topic?: string;
    extractedQuestion?: string;
    originalQuestion?: string;
    explanationIntroduction?: string;
    sections?: Array<{ body?: string }>;
    verificationStatus?: string;
    subject?: string;
  };
  mode: "answer" | "guide" | "explain";
  explanationMode?: string;
  now: string;
}) {
  const title = deriveLessonTitle(input.lesson);
  const summary = deriveLessonSummary(input.lesson);
  const verified = deriveVerified(input.lesson);
  return {
    uid: input.uid,
    userId: input.uid,
    title,
    summary,
    status: "in_progress" as const,
    masteryScore: 0.45,
    verified,
    thumbnail: null as string | null,
    saved: false,
    mode: input.mode,
    explanationMode:
      input.explanationMode === "video" ? "video" : "written",
    listSubject: input.lesson.subject || "General",
    updatedAt: input.now,
  };
}
