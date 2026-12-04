import { Type } from "@google/genai";
import { friendlyAiError, generateWithFallback, getFastModel } from "@/lib/agents/models";
import { TEACHBACK_PROMPT } from "@/lib/agents/prompts";
import {
  TeachBackResultSchema,
  type TeachBackResult,
} from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

export async function gradeTeachBack(input: {
  topic: string;
  keyIdeas: string[];
  studentExplanation: string;
  learnerContext?: string;
}): Promise<TeachBackResult> {
  try {
    const response = await generateWithFallback({
      model: getFastModel(),
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${input.learnerContext || ""}

Topic: ${input.topic}
Key ideas the student should cover:
${input.keyIdeas.map((k, i) => `${i + 1}. ${k}`).join("\n")}

Student teach-back:
${input.studentExplanation.trim()}

Return JSON only.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: TEACHBACK_PROMPT,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            level: {
              type: Type.STRING,
              format: "enum",
              enum: ["got_it", "partly", "not_yet"],
            },
            coveredIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
            feedback: { type: Type.STRING },
            followUpQuestion: { type: Type.STRING },
          },
          required: ["level", "coveredIdeas", "missingIdeas", "feedback"],
        },
      },
    });

    return TeachBackResultSchema.parse(parseJsonObject(extractModelText(response)));
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }
}