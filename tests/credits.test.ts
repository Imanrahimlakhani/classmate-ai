import { describe, expect, it } from "vitest";
import { VIDEO_CREDIT_COST, REGISTRATION_BONUS } from "@/lib/config";
import {
  LessonContentSchema,
  normalizeLessonContent,
} from "@/lib/schemas/lesson";

describe("credit constants", () => {
  it("awards 20 registration credits and charges 5 for video", () => {
    expect(REGISTRATION_BONUS).toBe(20);
    expect(VIDEO_CREDIT_COST).toBe(5);
  });
});

describe("lesson schema", () => {
  it("rejects empty sections and steps", () => {
    const result = LessonContentSchema.safeParse({
      originalQuestion: "q",
      extractedQuestion: "q",
      inputType: "TEXT",
      subject: "Math",
      topic: "Algebra",
      difficulty: "beginner",
      teachingLevel: "primary",
      language: "en",
      conceptsRequired: [],
      relevantFormulas: [],
      explanationIntroduction: "",
      sections: [],
      solutionSteps: [],
      finalAnswer: "1",
      verificationDetails: "none",
      verificationStatus: "UNVERIFIED",
      confidenceNotes: "n",
      videoScript: "s",
      videoScenes: [],
    });
    expect(result.success).toBe(false);
  });

  it("normalizes legacy easy/medium lessons into sections", () => {
    const lesson = normalizeLessonContent({
      originalQuestion: "q",
      extractedQuestion: "q",
      inputType: "TEXT",
      subject: "Math",
      topic: "Time",
      difficulty: "easy",
      language: "en",
      conceptsRequired: [],
      relevantFormulas: [],
      explanationIntroduction: "Let's solve this.",
      solutionSteps: [
        {
          stepNumber: 1,
          title: "Part 1",
          action: "Subtract the times",
          explanation: "11:20 minus 08:35 is 2 hours 45 minutes.",
        },
      ],
      finalAnswer: "2 hours 45 minutes",
      verificationDetails: "checked",
      verificationStatus: "VERIFIED",
      confidenceNotes: "ok",
      videoScript: "script",
      videoScenes: [
        {
          type: "INTRO",
          title: "Hi",
          narration: "Hello",
          visualText: "Hello",
        },
        {
          type: "QUESTION",
          title: "Q",
          narration: "Question",
          visualText: "Question",
        },
        {
          type: "ENDING",
          title: "Bye",
          narration: "Done",
          visualText: "Done",
        },
      ],
    });

    expect(lesson.difficulty).toBe("beginner");
    expect(lesson.teachingLevel).toBe("primary");
    expect(lesson.sections.length).toBeGreaterThan(0);
    expect(lesson.sections[0]?.heading).toBe("Part 1");
  });
});
