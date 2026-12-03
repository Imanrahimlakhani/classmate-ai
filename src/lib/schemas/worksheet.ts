import { z } from "zod";

export const WorksheetQuestionStatusSchema = z.enum([
  "pending",
  "in_progress",
  "completed",
]);

export const WorksheetQuestionSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  /** Display label like "Q1" or "1(a)" */
  label: z.string().min(1),
  /** Full extracted question text */
  prompt: z.string().min(1),
  status: WorksheetQuestionStatusSchema.default("pending"),
  lessonId: z.string().optional(),
});

export const WorksheetExtractSchema = z.object({
  title: z.string().default("Worksheet"),
  subject: z.string().default("General"),
  language: z.string().default("en"),
  questions: z
    .array(
      z.object({
        label: z.string().min(1),
        prompt: z.string().min(1),
      }),
    )
    .min(1),
});

export type WorksheetQuestionStatus = z.infer<
  typeof WorksheetQuestionStatusSchema
>;
export type WorksheetQuestion = z.infer<typeof WorksheetQuestionSchema>;
export type WorksheetExtract = z.infer<typeof WorksheetExtractSchema>;

export type StoredWorksheet = {
  worksheetId: string;
  userId: string;
  title: string;
  subject: string;
  language: string;
  questions: WorksheetQuestion[];
  createdAt: string;
  updatedAt: string;
};
