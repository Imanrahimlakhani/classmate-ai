import { describe, expect, it } from "vitest";
import { VIDEO_CREDIT_COST, REGISTRATION_BONUS } from "@/lib/config";
import { LessonContentSchema } from "@/lib/schemas/lesson";

describe("credit constants", () => {
  it("awards 20 registration credits and charges 5 for video", () => {
    expect(REGISTRATION_BONUS).toBe(20);
    expect(VIDEO_CREDIT_COST).toBe(5);
  });
});

describe("lesson schema", () => {
  it("rejects empty solution steps", () => {
    const result = LessonContentSchema.safeParse({
      originalQuestion: "q",
      extractedQuestion: "q",
      inputType: "TEXT",
      subject: "Math",
      topic: "Algebra",
      difficulty: "beginner",
      language: "en",
      conceptsRequired: [],
      relevantFormulas: [],
      explanationIntroduction: "intro",
      solutionSteps: [],
      finalAnswer: "1",
      verificationDetails: "none",
      verificationStatus: "UNVERIFIED",
      confidenceNotes: "n",
      additionalExample: "e",
      practiceQuestion: "p",
      videoScript: "s",
      videoScenes: [],
    });
    expect(result.success).toBe(false);
  });
});
