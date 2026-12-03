import { z } from "zod";

export const LessonSectionSchema = z.object({
  heading: z.string().min(1),
  /** Student-facing Markdown (may include $...$ / $$...$$ math). */
  body: z.string().min(1),
});

export const SolutionStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  title: z.string().min(1),
  action: z.string().min(1),
  explanation: z.string().min(1),
  formula: z.string().optional(),
  visualInstruction: z.string().optional(),
});

export const VideoSceneSchema = z.object({
  type: z.enum([
    "INTRO",
    "QUESTION",
    "CONCEPT",
    "FORMULA",
    "SOLUTION_STEP",
    "DIAGRAM",
    "SUMMARY",
    "ENDING",
  ]),
  title: z.string().min(1),
  narration: z.string().min(1),
  visualText: z.string().min(1),
  formula: z.string().optional(),
  durationHintSec: z.number().positive().optional(),
});

export const LessonContentSchema = z.object({
  originalQuestion: z.string(),
  extractedQuestion: z.string().min(1),
  inputType: z.enum(["TEXT", "CAMERA", "UPLOAD"]),
  subject: z.string().min(1),
  topic: z.string().min(1),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  teachingLevel: z.enum(["primary", "middle", "high", "university"]),
  language: z.enum(["en", "ur"]).or(z.string().min(2)),
  conceptsRequired: z.array(z.string()).default([]),
  relevantFormulas: z.array(z.string()).default([]),
  /** Optional short opener. Prefer empty string when not needed. */
  explanationIntroduction: z.string().default(""),
  /**
   * Preferred student-facing structure: natural teacher sections in Markdown.
   * For multi-part questions, use one section per part.
   */
  sections: z.array(LessonSectionSchema).min(1),
  /**
   * Compact steps for video scene planning / backwards compatibility.
   * Keep few and natural — not one step per tiny arithmetic op.
   */
  solutionSteps: z.array(SolutionStepSchema).min(1),
  finalAnswer: z.string().min(1),
  /** Internal verification notes — not shown verbatim to students. */
  verificationDetails: z.string().default(""),
  verificationStatus: z.enum([
    "VERIFIED",
    "PARTIALLY_VERIFIED",
    "NEEDS_CLARIFICATION",
    "UNVERIFIED",
  ]),
  confidenceNotes: z.string().default(""),
  additionalExample: z.string().optional().or(z.literal("")),
  practiceQuestion: z.string().optional().or(z.literal("")),
  videoScript: z.string().min(1),
  videoScenes: z.array(VideoSceneSchema).min(3),
});

export type LessonSection = z.infer<typeof LessonSectionSchema>;
export type SolutionStep = z.infer<typeof SolutionStepSchema>;
export type VideoScene = z.infer<typeof VideoSceneSchema>;
export type LessonContent = z.infer<typeof LessonContentSchema>;

/** Legacy aliases used by older imports */
export const solutionStepSchema = SolutionStepSchema;
export const videoSceneSchema = VideoSceneSchema;
export const lessonContentSchema = LessonContentSchema;

export function normalizeLessonContent(raw: unknown): LessonContent {
  const obj = (raw && typeof raw === "object" ? { ...(raw as object) } : {}) as Record<
    string,
    unknown
  >;

  // Map older difficulty labels
  if (obj.difficulty === "easy") obj.difficulty = "beginner";
  if (obj.difficulty === "medium") obj.difficulty = "intermediate";
  if (obj.difficulty === "hard") obj.difficulty = "advanced";

  if (!obj.teachingLevel) {
    const d = String(obj.difficulty || "intermediate");
    obj.teachingLevel =
      d === "beginner" ? "primary" : d === "advanced" ? "high" : "middle";
  }

  // Build sections from legacy solutionSteps if missing
  if (!Array.isArray(obj.sections) || (obj.sections as unknown[]).length === 0) {
    const steps = Array.isArray(obj.solutionSteps)
      ? (obj.solutionSteps as Array<Record<string, unknown>>)
      : [];
    if (steps.length > 0) {
      obj.sections = steps.map((s) => ({
        heading: String(s.title || `Step ${s.stepNumber || ""}`),
        body: [s.action, s.explanation, s.formula ? `$$${s.formula}$$` : ""]
          .filter(Boolean)
          .join("\n\n"),
      }));
    } else if (obj.explanationIntroduction) {
      obj.sections = [
        {
          heading: "Explanation",
          body: String(obj.explanationIntroduction),
        },
      ];
    }
  }

  // Build compact solutionSteps from sections if missing
  if (
    !Array.isArray(obj.solutionSteps) ||
    (obj.solutionSteps as unknown[]).length === 0
  ) {
    const sections = Array.isArray(obj.sections)
      ? (obj.sections as Array<Record<string, unknown>>)
      : [];
    obj.solutionSteps = sections.map((s, i) => ({
      stepNumber: i + 1,
      title: String(s.heading || `Part ${i + 1}`),
      action: "Explain",
      explanation: String(s.body || ""),
    }));
  }

  if (typeof obj.explanationIntroduction !== "string") {
    obj.explanationIntroduction = "";
  }
  if (typeof obj.verificationDetails !== "string") {
    obj.verificationDetails = "";
  }
  if (typeof obj.confidenceNotes !== "string") {
    obj.confidenceNotes = "";
  }

  return LessonContentSchema.parse(obj);
}
