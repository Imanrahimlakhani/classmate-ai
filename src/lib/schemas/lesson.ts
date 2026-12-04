import { z } from "zod";
import { sanitizeTeacherText } from "@/lib/lesson/sanitizeTeacherText";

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

export const CheckQuestionSchema = z.object({
  /** Short question that checks understanding of the taught concept. */
  prompt: z.string().min(1),
  /** Canonical answer for server-side grading — never show in UI. */
  expectedAnswer: z.string().min(1),
  /** Main concept this check targets. */
  conceptFocus: z.string().min(1),
  hint: z.string().optional().or(z.literal("")),
});

export const VisualAidSchema = z.object({
  /** Short student-facing title */
  title: z.string().min(1),
  /**
   * mermaid: flowchart / timeline / number-line style diagrams
   * svg: simple inline SVG markup for shapes / balance scales
   */
  kind: z.enum(["mermaid", "svg"]),
  /** Mermaid source OR raw SVG markup (svg only, no scripts) */
  content: z.string().min(1),
  caption: z.string().optional().or(z.literal("")),
  /** Optional section heading this visual belongs next to */
  afterHeading: z.string().optional().or(z.literal("")),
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
  /**
   * Adaptive teaching: a quick check after the explanation.
   * Generated with every lesson so ClassMate can teach, not only answer.
   */
  checkQuestion: CheckQuestionSchema.optional(),
  /** Whiteboard-style visuals for the written lesson (diagrams, number lines, etc.). */
  visualAids: z.array(VisualAidSchema).default([]),
  videoScript: z.string().min(1),
  videoScenes: z.array(VideoSceneSchema).min(3),
  /** Adaptive teacher: answer-only, explain, or legacy guide. */
  mode: z.enum(["answer", "explain", "guide"]).optional(),
  /** 2–6 bullet ideas for teach-back / memory. */
  keyIdeas: z.array(z.string()).default([]),
  /** Hidden verified steps for Guide mode. */
  guideSteps: z
    .array(
      z.object({
        id: z.string(),
        goal: z.string(),
        expected: z.string(),
        hint1: z.string(),
        hint2: z.string(),
        explanation: z.string(),
      }),
    )
    .optional(),
  guideState: z
    .object({
      currentStepIndex: z.number().int().nonnegative().default(0),
      stepsProgress: z
        .array(
          z.object({
            stepId: z.string(),
            status: z.enum(["pending", "active", "completed", "revealed"]),
            attempts: z.number().int().nonnegative().default(0),
            lastAttempt: z.string().optional(),
          }),
        )
        .default([]),
      completed: z.boolean().default(false),
      teachBackDone: z.boolean().default(false),
      updatedAt: z.string().optional(),
    })
    .optional(),
  verificationReport: z
    .object({
      items: z.array(
        z.object({
          label: z.string(),
          ok: z.boolean(),
        }),
      ),
      summary: z.string().optional(),
    })
    .optional(),
  factCheck: z
    .object({
      claims: z.array(
        z.object({
          claim: z.string(),
          ok: z.boolean(),
          correction: z.string().optional(),
        }),
      ),
    })
    .optional(),
});

export type LessonSection = z.infer<typeof LessonSectionSchema>;
export type SolutionStep = z.infer<typeof SolutionStepSchema>;
export type VideoScene = z.infer<typeof VideoSceneSchema>;
export type CheckQuestion = z.infer<typeof CheckQuestionSchema>;
export type VisualAid = z.infer<typeof VisualAidSchema>;
export type LessonContent = z.infer<typeof LessonContentSchema>;

export const MasteryCheckResultSchema = z.object({
  isCorrect: z.boolean(),
  /** Warm teacher feedback in Markdown. */
  feedback: z.string().min(1),
  /** Short name of the misconception if wrong. */
  misconception: z.string().default(""),
  /** Different explanation if the student was wrong. */
  reteach: z.string().default(""),
  masteryStatus: z.enum(["MASTERED", "LEARNING", "STRUGGLING"]),
  nextCheck: CheckQuestionSchema.nullable().optional(),
});

export type MasteryCheckResult = z.infer<typeof MasteryCheckResultSchema>;

/** Legacy aliases used by older imports */
export const solutionStepSchema = SolutionStepSchema;
export const videoSceneSchema = VideoSceneSchema;
export const lessonContentSchema = LessonContentSchema;

const SCENE_TYPES = [
  "INTRO",
  "QUESTION",
  "CONCEPT",
  "FORMULA",
  "SOLUTION_STEP",
  "DIAGRAM",
  "SUMMARY",
  "ENDING",
] as const;

function coerceTeachingLevel(value: unknown, difficulty?: unknown): string {
  const raw = String(value || "").toLowerCase();
  if (raw.includes("prim") || raw.includes("elementary") || raw.includes("grade 1") || raw.includes("grade 2") || raw.includes("grade 3") || raw.includes("grade 4") || raw.includes("grade 5")) {
    return "primary";
  }
  if (raw.includes("middle") || raw.includes("junior") || raw.includes("grade 6") || raw.includes("grade 7") || raw.includes("grade 8")) {
    return "middle";
  }
  if (raw.includes("high") || raw.includes("secondary") || raw.includes("grade 9") || raw.includes("grade 10") || raw.includes("grade 11") || raw.includes("grade 12") || raw.includes("a-level") || raw.includes("o-level")) {
    return "high";
  }
  if (raw.includes("univ") || raw.includes("college") || raw.includes("undergrad") || raw.includes("tertiary")) {
    return "university";
  }
  if (raw === "primary" || raw === "middle" || raw === "high" || raw === "university") {
    return raw;
  }
  const d = String(difficulty || "intermediate").toLowerCase();
  if (d === "beginner" || d === "easy") return "primary";
  if (d === "advanced" || d === "hard") return "high";
  return "middle";
}

function coerceSceneType(value: unknown, index: number, total: number): string {
  const raw = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if ((SCENE_TYPES as readonly string[]).includes(raw)) return raw;

  if (raw.includes("INTRO") || raw.includes("OPEN") || raw.includes("WELCOME")) {
    return "INTRO";
  }
  if (raw.includes("QUESTION") || raw.includes("PROBLEM") || raw.includes("PROMPT")) {
    return "QUESTION";
  }
  if (raw.includes("CONCEPT") || raw.includes("THEORY") || raw.includes("IDEA")) {
    return "CONCEPT";
  }
  if (raw.includes("FORMULA") || raw.includes("EQUATION")) {
    return "FORMULA";
  }
  if (
    raw.includes("SOLUTION") ||
    raw.includes("STEP") ||
    raw.includes("WORK") ||
    raw.includes("CALC")
  ) {
    return "SOLUTION_STEP";
  }
  if (raw.includes("DIAGRAM") || raw.includes("FIGURE") || raw.includes("GRAPH")) {
    return "DIAGRAM";
  }
  if (
    raw.includes("SUMMARY") ||
    raw.includes("RECAP") ||
    raw.includes("REVIEW") ||
    raw.includes("CONCLUSION")
  ) {
    return "SUMMARY";
  }
  if (raw.includes("END") || raw.includes("CLOSE") || raw.includes("BYE")) {
    return "ENDING";
  }

  if (index === 0) return "INTRO";
  if (index === total - 1) return "ENDING";
  if (index === 1) return "QUESTION";
  return "SOLUTION_STEP";
}

export function normalizeLessonContent(raw: unknown): LessonContent {
  const obj = (raw && typeof raw === "object" ? { ...(raw as object) } : {}) as Record<
    string,
    unknown
  >;

  // Map older difficulty labels
  const difficultyRaw = String(obj.difficulty || "").toLowerCase();
  if (difficultyRaw === "easy") obj.difficulty = "beginner";
  else if (difficultyRaw === "medium") obj.difficulty = "intermediate";
  else if (difficultyRaw === "hard") obj.difficulty = "advanced";
  else if (
    !["beginner", "intermediate", "advanced"].includes(difficultyRaw)
  ) {
    obj.difficulty = "intermediate";
  }

  obj.teachingLevel = coerceTeachingLevel(obj.teachingLevel, obj.difficulty);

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

  const inputType = String(obj.inputType || "TEXT").toUpperCase();
  obj.inputType = ["TEXT", "CAMERA", "UPLOAD"].includes(inputType)
    ? inputType
    : "TEXT";

  const verification = String(obj.verificationStatus || "UNVERIFIED")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  obj.verificationStatus = [
    "VERIFIED",
    "PARTIALLY_VERIFIED",
    "NEEDS_CLARIFICATION",
    "UNVERIFIED",
  ].includes(verification)
    ? verification
    : "UNVERIFIED";

  if (Array.isArray(obj.videoScenes)) {
    const scenes = obj.videoScenes as Array<Record<string, unknown>>;
    obj.videoScenes = scenes.map((scene, index) => {
      const next: Record<string, unknown> = {
        type: coerceSceneType(scene.type, index, scenes.length),
        title: String(scene.title || `Scene ${index + 1}`),
        narration: String(
          scene.narration || scene.visualText || scene.title || "Let's continue.",
        ),
        visualText: String(scene.visualText || scene.title || "ClassMate AI"),
      };
      if (scene.formula !== undefined && scene.formula !== null && String(scene.formula).trim()) {
        next.formula = String(scene.formula);
      }
      if (typeof scene.durationHintSec === "number" && scene.durationHintSec > 0) {
        next.durationHintSec = scene.durationHintSec;
      }
      return next;
    });
  }

  if (!Array.isArray(obj.videoScenes) || (obj.videoScenes as unknown[]).length < 3) {
    const sections = Array.isArray(obj.sections)
      ? (obj.sections as Array<Record<string, unknown>>)
      : [];
    obj.videoScenes = [
      {
        type: "INTRO",
        title: "Let's learn together",
        narration: "Hi! Let's work through this question together.",
        visualText: "ClassMate AI",
      },
      {
        type: "QUESTION",
        title: "The question",
        narration: String(obj.extractedQuestion || obj.originalQuestion || "Here is the question."),
        visualText: String(obj.extractedQuestion || obj.originalQuestion || "Question"),
      },
      ...sections.slice(0, 4).map((section, index) => ({
        type: "SOLUTION_STEP",
        title: String(section.heading || `Step ${index + 1}`),
        narration: String(section.body || "").slice(0, 400),
        visualText: String(section.heading || `Step ${index + 1}`),
      })),
      {
        type: "ENDING",
        title: "Final answer",
        narration: String(obj.finalAnswer || "That's the answer."),
        visualText: String(obj.finalAnswer || "Done"),
      },
    ];
  }

  if (!obj.videoScript) {
    obj.videoScript = Array.isArray(obj.videoScenes)
      ? (obj.videoScenes as Array<Record<string, unknown>>)
          .map((s) => String(s.narration || ""))
          .join("\n\n")
      : String(obj.finalAnswer || "Lesson");
  }

  // Normalize visual aids (drop empty / unsafe svg)
  if (Array.isArray(obj.visualAids)) {
    obj.visualAids = (obj.visualAids as Array<Record<string, unknown>>)
      .map((v) => {
        const kind = String(v.kind || "mermaid").toLowerCase() === "svg" ? "svg" : "mermaid";
        let content = String(v.content || "").trim();
        if (kind === "svg") {
          // Strip scripts / event handlers for safety
          content = content
            .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
            .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
          if (!content.includes("<svg")) content = "";
        }
        return {
          title: String(v.title || "Diagram").trim() || "Diagram",
          kind,
          content,
          caption: v.caption == null ? "" : String(v.caption),
          afterHeading: v.afterHeading == null ? "" : String(v.afterHeading),
        };
      })
      .filter((v) => v.content.length > 0)
      .slice(0, 6);
  } else {
    obj.visualAids = [];
  }

  if (!Array.isArray(obj.keyIdeas) || (obj.keyIdeas as unknown[]).length === 0) {
    const concepts = Array.isArray(obj.conceptsRequired)
      ? (obj.conceptsRequired as string[])
      : [];
    obj.keyIdeas = [
      ...concepts.slice(0, 3),
      String(obj.topic || "core idea"),
    ].filter(Boolean);
  }

  if (obj.mode !== "answer" && obj.mode !== "guide" && obj.mode !== "explain") {
    delete obj.mode;
  }

  // Build adaptive check from practiceQuestion when structured check is missing.
  const existingCheck =
    obj.checkQuestion && typeof obj.checkQuestion === "object"
      ? (obj.checkQuestion as Record<string, unknown>)
      : null;
  const practice = String(obj.practiceQuestion || "").trim();
  if (!existingCheck?.prompt && practice) {
    obj.checkQuestion = {
      prompt: practice,
      expectedAnswer: String(obj.finalAnswer || "See lesson").slice(0, 200),
      conceptFocus: String(
        (Array.isArray(obj.conceptsRequired) &&
          (obj.conceptsRequired as string[])[0]) ||
          obj.topic ||
          "core idea",
      ),
      hint: "",
    };
  } else if (existingCheck?.prompt) {
    obj.checkQuestion = {
      prompt: String(existingCheck.prompt),
      expectedAnswer: String(
        existingCheck.expectedAnswer || obj.finalAnswer || "See lesson",
      ).slice(0, 240),
      conceptFocus: String(
        existingCheck.conceptFocus ||
          (Array.isArray(obj.conceptsRequired) &&
            (obj.conceptsRequired as string[])[0]) ||
          obj.topic ||
          "core idea",
      ),
      hint:
        existingCheck.hint === undefined || existingCheck.hint === null
          ? ""
          : String(existingCheck.hint),
    };
  }

  // Strip leaked HTML (<br>, etc.) from student-facing fields.
  if (typeof obj.explanationIntroduction === "string") {
    obj.explanationIntroduction = sanitizeTeacherText(
      obj.explanationIntroduction,
    );
  }
  if (typeof obj.finalAnswer === "string") {
    obj.finalAnswer = sanitizeTeacherText(obj.finalAnswer);
  }
  if (typeof obj.additionalExample === "string") {
    obj.additionalExample = sanitizeTeacherText(obj.additionalExample);
  }
  if (Array.isArray(obj.sections)) {
    obj.sections = (obj.sections as Array<Record<string, unknown>>).map(
      (s) => ({
        ...s,
        heading: sanitizeTeacherText(String(s.heading || "")),
        body: sanitizeTeacherText(String(s.body || "")),
      }),
    );
  }

  return LessonContentSchema.parse(obj);
}
