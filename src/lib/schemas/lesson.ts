import { z } from "zod";

export const solutionStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  title: z.string().min(1),
  action: z.string().min(1),
  explanation: z.string().min(1),
  formula: z.string().optional(),
  visualInstruction: z.string().optional(),
});

export const videoSceneTypeSchema = z.enum([
  "INTRO",
  "QUESTION",
  "CONCEPT",
  "FORMULA",
  "SOLUTION_STEP",
  "DIAGRAM",
  "SUMMARY",
  "ENDING",
]);

export const videoSceneSchema = z.object({
  type: videoSceneTypeSchema,
  title: z.string().min(1),
  narration: z.string().min(1),
  visualText: z.string().min(1),
  formula: z.string().optional(),
  durationHintSec: z.number().positive().optional(),
});

export const lessonInputTypeSchema = z.enum(["TEXT", "CAMERA", "UPLOAD"]);

export const verificationStatusSchema = z.enum([
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "NEEDS_CLARIFICATION",
  "UNVERIFIED",
]);

export const lessonContentSchema = z.object({
  originalQuestion: z.string().min(1),
  extractedQuestion: z.string().min(1),
  inputType: lessonInputTypeSchema,
  subject: z.string().min(1),
  topic: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]),
  language: z.string().min(2),
  conceptsRequired: z.array(z.string()).default([]),
  relevantFormulas: z.array(z.string()).default([]),
  explanationIntroduction: z.string().min(1),
  solutionSteps: z.array(solutionStepSchema).min(1),
  finalAnswer: z.string().min(1),
  verificationDetails: z.string().min(1),
  verificationStatus: verificationStatusSchema,
  confidenceNotes: z.string().min(1),
  additionalExample: z.string().optional(),
  practiceQuestion: z.string().optional(),
  videoScript: z.string().min(1),
  videoScenes: z.array(videoSceneSchema).min(1),
});

export const lessonDocumentSchema = z.object({
  lessonId: z.string().min(1),
  userId: z.string().min(1),
  content: lessonContentSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

/** Alias for API routes and Gemini response validation */
export const LessonContentSchema = lessonContentSchema;

export type SolutionStep = z.infer<typeof solutionStepSchema>;
export type VideoScene = z.infer<typeof videoSceneSchema>;
export type LessonContent = z.infer<typeof lessonContentSchema>;
export type LessonDocument = z.infer<typeof lessonDocumentSchema>;