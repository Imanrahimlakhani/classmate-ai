import { Type } from "@google/genai";
import { friendlyAiError, generateWithFallback, getFastModel } from "@/lib/agents/models";
import { ASSESS_INPUT_PROMPT } from "@/lib/agents/prompts";
import { AssessInputSchema, type AssessInputResult } from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

export async function assessInput(input: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
}): Promise<AssessInputResult> {
  let response;
  try {
    response = await generateWithFallback({
      model: getFastModel(),
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: input.imageBase64,
                mimeType: input.mimeType,
              },
            },
            {
              text: `Assess this homework image. Caption: ${input.caption || "(none)"}\nReturn JSON.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: ASSESS_INPUT_PROMPT,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            readable: { type: Type.BOOLEAN },
            issues: { type: Type.ARRAY, items: { type: Type.STRING } },
            extractedText: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: ["readable", "issues", "extractedText", "confidence"],
        },
      },
    });
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }

  try {
    const raw = parseJsonObject(extractModelText(response)) as {
      readable?: boolean;
      issues?: string[];
      extractedText?: string;
      confidence?: number;
    };
    const allowed = new Set([
      "blurry",
      "cut_off",
      "multiple_questions",
      "not_study_content",
      "handwriting_unclear",
    ]);
    const issues = (raw.issues || [])
      .map((i) =>
        String(i)
          .toLowerCase()
          .replace(/\s+/g, "_"),
      )
      .filter((i) => allowed.has(i));
    return AssessInputSchema.parse({
      readable: Boolean(raw.readable),
      issues,
      extractedText: String(raw.extractedText || ""),
      confidence:
        typeof raw.confidence === "number" ? raw.confidence : 0.5,
    });
  } catch {
    return {
      readable: true,
      issues: [],
      extractedText: input.caption || "",
      confidence: 0.4,
    };
  }
}