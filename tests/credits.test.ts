import { describe, expect, it } from "vitest";
import { VIDEO_CREDIT_COST, REGISTRATION_BONUS } from "@/lib/config";
import {
  LessonContentSchema,
  normalizeLessonContent,
} from "@/lib/schemas/lesson";
import { WorksheetExtractSchema } from "@/lib/schemas/worksheet";
import {
  createInitialAgentSteps,
} from "@/components/lesson/AgentProcessPanel";
import { summarizeToolUse } from "@/lib/agent/progress";
import { reduceAgentSteps } from "@/components/lesson/AgentProcessPanel";

describe("credit constants", () => {
  it("awards 1000 registration credits and charges 5 for video", () => {
    expect(REGISTRATION_BONUS).toBe(1000);
    expect(VIDEO_CREDIT_COST).toBe(5);
  });
});

describe("worksheet extract schema", () => {
  it("accepts a multi-question worksheet scan", () => {
    const parsed = WorksheetExtractSchema.parse({
      title: "Algebra sheet",
      subject: "Math",
      language: "en",
      questions: [
        { label: "1", prompt: "Solve 2x+5=15" },
        { label: "2(a)", prompt: "Expand (x+1)^2" },
      ],
    });
    expect(parsed.questions).toHaveLength(2);
  });
});

describe("agent progress panel", () => {
  it("summarizes calculator tool use without dumping internals", () => {
    expect(
      summarizeToolUse(
        "calculator",
        { expression: "2*5" },
        { result: 10 },
      ),
    ).toBe("2*5 → 10");
  });

  it("marks understand completed when solve becomes active", () => {
    let steps = createInitialAgentSteps();
    steps = reduceAgentSteps(steps, {
      type: "step",
      id: "understand",
      status: "active",
    });
    steps = reduceAgentSteps(steps, {
      type: "step",
      id: "solve",
      status: "active",
      detail: "Running tools",
      tool: { name: "calculator", summary: "3+1 → 4" },
    });
    expect(steps.find((s) => s.id === "understand")?.status).toBe("completed");
    expect(steps.find((s) => s.id === "solve")?.status).toBe("active");
    expect(steps.find((s) => s.id === "solve")?.tools?.[0]?.name).toBe(
      "calculator",
    );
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

  it("keeps visualAids from the model", () => {
    const lesson = normalizeLessonContent({
      originalQuestion: "triangle",
      extractedQuestion: "Find the area of a triangle",
      inputType: "TEXT",
      subject: "Math",
      topic: "Geometry",
      difficulty: "beginner",
      teachingLevel: "middle",
      language: "en",
      conceptsRequired: ["area"],
      relevantFormulas: [],
      explanationIntroduction: "",
      sections: [{ heading: "Area", body: "Base times height over 2." }],
      solutionSteps: [
        {
          stepNumber: 1,
          title: "Area",
          action: "Explain",
          explanation: "Base times height over 2.",
        },
      ],
      finalAnswer: "6",
      verificationDetails: "ok",
      verificationStatus: "VERIFIED",
      confidenceNotes: "ok",
      visualAids: [
        {
          title: "Triangle",
          kind: "mermaid",
          content: "flowchart TD\nA[Base 4] --> B[Height 3]",
          caption: "Area pieces",
          afterHeading: "Area",
        },
      ],
      videoScript: "script",
      videoScenes: [
        { type: "INTRO", title: "Hi", narration: "Hi", visualText: "Hi" },
        { type: "QUESTION", title: "Q", narration: "Q", visualText: "Q" },
        { type: "ENDING", title: "Bye", narration: "Bye", visualText: "Bye" },
      ],
    });
    expect(lesson.visualAids).toHaveLength(1);
    expect(lesson.visualAids[0]?.kind).toBe("mermaid");
  });

  it("builds checkQuestion from practiceQuestion when missing", () => {
    const lesson = normalizeLessonContent({
      originalQuestion: "2x+5=15",
      extractedQuestion: "2x+5=15",
      inputType: "TEXT",
      subject: "Math",
      topic: "Equations",
      difficulty: "beginner",
      teachingLevel: "middle",
      language: "en",
      conceptsRequired: ["balance both sides"],
      relevantFormulas: [],
      explanationIntroduction: "",
      sections: [{ heading: "Solve", body: "Subtract 5, then divide by 2." }],
      solutionSteps: [
        {
          stepNumber: 1,
          title: "Solve",
          action: "Explain",
          explanation: "Subtract 5, then divide by 2.",
        },
      ],
      finalAnswer: "x = 5",
      verificationDetails: "ok",
      verificationStatus: "VERIFIED",
      confidenceNotes: "ok",
      practiceQuestion: "If 2x + 3 = 11, what do you subtract first?",
      videoScript: "script",
      videoScenes: [
        { type: "INTRO", title: "Hi", narration: "Hi", visualText: "Hi" },
        { type: "QUESTION", title: "Q", narration: "Q", visualText: "Q" },
        { type: "ENDING", title: "Bye", narration: "Bye", visualText: "Bye" },
      ],
    });

    expect(lesson.checkQuestion?.prompt).toContain("2x + 3 = 11");
    expect(lesson.checkQuestion?.conceptFocus).toBe("balance both sides");
  });

  it("coerces free-form teachingLevel and scene types from Gemini", () => {
    const lesson = normalizeLessonContent({
      originalQuestion: "q",
      extractedQuestion: "q",
      inputType: "TEXT",
      subject: "Math",
      topic: "Time",
      difficulty: "medium",
      teachingLevel: "Middle School",
      language: "en",
      conceptsRequired: [],
      relevantFormulas: [],
      explanationIntroduction: "",
      sections: [{ heading: "Part 1", body: "Work it out." }],
      solutionSteps: [
        {
          stepNumber: 1,
          title: "Part 1",
          action: "Explain",
          explanation: "Work it out.",
        },
      ],
      finalAnswer: "2 hours",
      verificationDetails: "ok",
      verificationStatus: "verified",
      confidenceNotes: "ok",
      videoScript: "script",
      videoScenes: [
        { type: "Intro", title: "Hi", narration: "Hi", visualText: "Hi" },
        {
          type: "solution",
          title: "Work",
          narration: "Work",
          visualText: "Work",
        },
        {
          type: "Conclusion",
          title: "Done",
          narration: "Done",
          visualText: "Done",
        },
      ],
    });

    expect(lesson.teachingLevel).toBe("middle");
    expect(lesson.difficulty).toBe("intermediate");
    expect(lesson.verificationStatus).toBe("VERIFIED");
    expect(lesson.videoScenes.map((s) => s.type)).toEqual([
      "INTRO",
      "SOLUTION_STEP",
      "SUMMARY",
    ]);
    expect(lesson.videoScenes.every((s) => !("formula" in s) || s.formula)).toBe(
      true,
    );
  });
});
