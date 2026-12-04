import { Type } from "@google/genai";
import { friendlyAiError, generateWithFallback, getFastModel } from "@/lib/agents/models";
import { DIAGNOSE_PROMPT } from "@/lib/agents/prompts";
import {
  DiagnoseResultSchema,
  MisconceptionTypeSchema,
  type DiagnoseResult,
  type GuideStep,
} from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

export async function diagnoseMisconception(input: {
  problem: string;
  correctStep: GuideStep | { expected: string; goal?: string };
  studentAnswer: string;
  learnerContext?: string;
  priorCount?: number;
}): Promise<DiagnoseResult> {
  try {
    const response = await generateWithFallback({
      model: getFastModel(),
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${input.learnerContext || ""}

Problem: ${input.problem}
Correct step / expected: ${input.correctStep.expected}
Step goal: ${"goal" in input.correctStep ? input.correctStep.goal || "" : ""}
Student answer: ${input.studentAnswer}

Return JSON diagnosis.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: DIAGNOSE_PROMPT,
        temperature: 0.25,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            whatTheyDid: { type: Type.STRING },
            whyItsWrong: { type: Type.STRING },
            fix: { type: Type.STRING },
            encouragement: { type: Type.STRING },
            similarQuestion: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
              },
              required: ["question", "answer"],
            },
          },
          required: [
            "type",
            "whatTheyDid",
            "whyItsWrong",
            "fix",
            "encouragement",
            "similarQuestion",
          ],
        },
      },
    });

    const raw = parseJsonObject(extractModelText(response)) as Record<
      string,
      unknown
    >;
    const typeParsed = MisconceptionTypeSchema.safeParse(raw.type);
    const parsed = DiagnoseResultSchema.parse({
      ...raw,
      type: typeParsed.success ? typeParsed.data : "other",
      similarQuestion:
        raw.similarQuestion && typeof raw.similarQuestion === "object"
          ? raw.similarQuestion
          : {
              question: "Try the same idea with different numbers.",
              answer: input.correctStep.expected,
            },
    });

    if (!parsed.similarQuestion.answer.trim()) {
      parsed.similarQuestion = {
        question: "Try the same idea with different numbers.",
        answer: input.correctStep.expected,
      };
    }

    if ((input.priorCount || 0) >= 2) {
      parsed.repeatNote = `This ${parsed.type.replace(/_/g, " ")} showed up before too. Here's a trick to remember it: ${parsed.fix}`;
    }

    return parsed;
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }
}