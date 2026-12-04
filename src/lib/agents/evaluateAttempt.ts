import { Type } from "@google/genai";
import { stepsAlgebraicallyEqual, latexToPlain } from "@/lib/visual/latexMath";
import { friendlyAiError, generateWithFallback, getFastModel } from "@/lib/agents/models";
import { EVALUATE_ATTEMPT_PROMPT } from "@/lib/agents/prompts";
import {
  EvaluateAttemptSchema,
  type EvaluateAttemptResult,
  type GuideStep,
} from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

function looksMath(text: string): boolean {
  return /[=+\-*/^\\]|\\frac|\d/.test(text);
}

export async function evaluateAttempt(input: {
  step: GuideStep;
  attempt: string;
  learnerContext?: string;
  subject?: string;
}): Promise<EvaluateAttemptResult> {
  const attempt = input.attempt.trim();
  const expected = input.step.expected.trim();
  if (!attempt) {
    return {
      correct: false,
      partiallyCorrect: false,
      reason: "Try writing your next step.",
    };
  }

  // Fast path: algebraic equivalence.
  if (looksMath(expected) || looksMath(attempt)) {
    if (stepsAlgebraicallyEqual(expected, attempt)) {
      return {
        correct: true,
        partiallyCorrect: false,
        reason: "That matches the expected step.",
      };
    }
    const a = latexToPlain(attempt).toLowerCase();
    const e = latexToPlain(expected).toLowerCase();
    if (a && e && (a === e || a.includes(e) || e.includes(a))) {
      return {
        correct: true,
        partiallyCorrect: false,
        reason: "Equivalent form — great.",
      };
    }
  }

  try {
    const response = await generateWithFallback({
      model: getFastModel(),
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${input.learnerContext || ""}

Step goal: ${input.step.goal}
Expected answer: ${expected}
Student attempt: ${attempt}
Subject: ${input.subject || "General"}

Return JSON only.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: EVALUATE_ATTEMPT_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            correct: { type: Type.BOOLEAN },
            partiallyCorrect: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
          required: ["correct", "partiallyCorrect", "reason"],
        },
      },
    });

    const raw = parseJsonObject(extractModelText(response));
    return EvaluateAttemptSchema.parse(raw);
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }
}
