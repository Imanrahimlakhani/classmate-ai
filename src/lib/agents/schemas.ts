import { z } from "zod";

export const TeachingModeSchema = z.enum(["answer", "explain", "guide"]);

export const GuideStepSchema = z.object({
  id: z.string().min(1).default("step"),
  goal: z.string().min(1).default("Work this step"),
  expected: z.string().default(""),
  hint1: z.string().min(1).default("What is the first thing you can figure out?"),
  hint2: z.string().min(1).default("Re-read what the question asks for."),
  explanation: z.string().min(1).default("Here is how this step works."),
});

export const GuidePlanSchema = z.object({
  intro: z
    .string()
    .min(1)
    .default("Let's solve this together, one step at a time."),
  finalAnswer: z.string().min(1).default("See the last guided step."),
  keyIdeas: z.array(z.string()).min(1).max(8).default([
    "Follow each step carefully",
    "Check your final answer",
  ]),
  steps: z.array(GuideStepSchema).min(1).max(10),
  subject: z.string().default("General"),
  topic: z.string().default("Lesson"),
});

export const GuideStepProgressSchema = z.object({
  stepId: z.string(),
  status: z.enum(["pending", "active", "completed", "revealed"]),
  attempts: z.number().int().nonnegative().default(0),
  lastAttempt: z.string().optional(),
});

export const GuideStateSchema = z.object({
  currentStepIndex: z.number().int().nonnegative().default(0),
  stepsProgress: z.array(GuideStepProgressSchema).default([]),
  completed: z.boolean().default(false),
  teachBackDone: z.boolean().default(false),
  updatedAt: z.string().optional(),
});

export const MisconceptionTypeSchema = z.enum([
  "sign_error",
  "wrong_operation",
  "one_side_only",
  "arithmetic_slip",
  "concept_gap",
  "misread_question",
  "unit_error",
  "grammar_rule",
  "other",
]);

export const DiagnoseResultSchema = z.object({
  type: MisconceptionTypeSchema,
  whatTheyDid: z.string().min(1),
  whyItsWrong: z.string().min(1),
  fix: z.string().min(1),
  encouragement: z.string().min(1),
  similarQuestion: z.object({
    question: z.string().min(1),
    answer: z.string().min(1),
  }),
  repeatNote: z.string().optional(),
});

export const EvaluateAttemptSchema = z.object({
  correct: z.boolean(),
  partiallyCorrect: z.boolean().default(false),
  reason: z.string().default(""),
});

export const TeachBackResultSchema = z.object({
  level: z.enum(["got_it", "partly", "not_yet"]),
  coveredIdeas: z.array(z.string()).default([]),
  missingIdeas: z.array(z.string()).default([]),
  feedback: z.string().min(1),
  followUpQuestion: z.string().optional(),
});

export const FactClaimSchema = z.object({
  claim: z.string().min(1),
  ok: z.boolean(),
  correction: z.string().optional(),
});

export const FactCheckSchema = z.object({
  claims: z.array(FactClaimSchema).default([]),
});

export const AssessInputSchema = z.object({
  readable: z.boolean(),
  issues: z
    .array(
      z.enum([
        "blurry",
        "cut_off",
        "multiple_questions",
        "not_study_content",
        "handwriting_unclear",
      ]),
    )
    .default([]),
  extractedText: z.string().default(""),
  confidence: z.number().min(0).max(1).default(0.5),
});

export const VerificationReportSchema = z.object({
  items: z.array(
    z.object({
      label: z.string(),
      ok: z.boolean(),
    }),
  ),
  summary: z.string().optional(),
});

export const ReexplainStyleSchema = z.enum([
  "diagram",
  "story",
  "smaller_steps",
  "simpler_words",
  "visual_lesson",
]);

export type GuideStep = z.infer<typeof GuideStepSchema>;
export type GuidePlan = z.infer<typeof GuidePlanSchema>;
export type GuideState = z.infer<typeof GuideStateSchema>;
export type DiagnoseResult = z.infer<typeof DiagnoseResultSchema>;
export type EvaluateAttemptResult = z.infer<typeof EvaluateAttemptSchema>;
export type TeachBackResult = z.infer<typeof TeachBackResultSchema>;
export type FactCheckResult = z.infer<typeof FactCheckSchema>;
export type AssessInputResult = z.infer<typeof AssessInputSchema>;
export type VerificationReport = z.infer<typeof VerificationReportSchema>;
export type ReexplainStyle = z.infer<typeof ReexplainStyleSchema>;
