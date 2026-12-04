import { Type } from "@google/genai";
import { friendlyAiError, generateWithFallback, getFastModel } from "@/lib/agents/models";
import { FACTCHECK_PROMPT } from "@/lib/agents/prompts";
import { FactCheckSchema, type FactCheckResult } from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

export async function factCheck(lessonText: string): Promise<FactCheckResult> {
  const text = lessonText.trim().slice(0, 6000);
  if (!text) return { claims: [] };

  try {
    async function run(payload: string) {
      const response = await generateWithFallback({
        model: getFastModel(),
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Fact-check this lesson text:\n\n${payload}\n\nReturn JSON.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: FACTCHECK_PROMPT,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              claims: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    claim: { type: Type.STRING },
                    ok: { type: Type.BOOLEAN },
                    correction: { type: Type.STRING },
                  },
                  required: ["claim", "ok"],
                },
              },
            },
            required: ["claims"],
          },
        },
      });
      return FactCheckSchema.parse(parseJsonObject(extractModelText(response)));
    }

    let result = await run(text);
    const failed = result.claims.filter((c) => !c.ok);
    if (failed.length) {
      const repaired = `${text}\n\nPlease revise these claims:\n${failed
        .map((f) => `- ${f.claim} → ${f.correction || "fix"}`)
        .join("\n")}`;
      result = await run(repaired.slice(0, 6000));
    }
    return result;
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }
}