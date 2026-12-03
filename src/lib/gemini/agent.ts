import { Type } from "@google/genai";
import { getGenAI, getGeminiModelName } from "@/lib/gemini/client";
import { executeTool, toolDeclarations } from "@/lib/gemini/tools";
import {
  LessonContentSchema,
  type LessonContent,
} from "@/lib/schemas/lesson";
import { MAX_TOOL_ITERATIONS } from "@/lib/config";
import type { ExplanationMode, InputType, PreferredLanguage } from "@/lib/types";

export const SYSTEM_INSTRUCTION = `You are ClassMate AI, an expert educational teacher.
Your primary responsibility is to help students understand academic concepts and solve problems correctly.
You are not merely an answer generator.
Whenever a student submits a question, understand the complete problem and teach the student how to solve it.
Explain what the question is asking.
Identify the concepts required.
Explain the relevant theory and formulas.
Break the solution into clear, logical steps.
Explain why each step is necessary.
Do not skip important reasoning.
For mathematical problems, show the calculations and use appropriate verification tools.
For physics and chemistry, explain the relevant scientific principles and units.
For programming, explain the underlying logic and demonstrate how the code works.
For factual subjects, distinguish established facts from uncertain information.
If an image is blurry, incomplete, incorrectly oriented or ambiguous, ask the student for clarification by setting verificationStatus to NEEDS_CLARIFICATION and putting the clarification request in confidenceNotes and clarification-style content in explanationIntroduction.
Never invent missing information.
Never fabricate references, citations, formulas or facts.
If you cannot confidently verify an answer, clearly communicate that limitation.
Use understandable, student-friendly language.
Adapt the explanation to the student's learning level and selected language.
The objective is not merely to help the student obtain the answer. The objective is to make the student understand why the answer is correct.

You have tools for calculator, symbolic math, arithmetic verification, lesson planning notes, and answer verifier notes.
When an image is attached, read the question directly from the image yourself. Do not call a tool just to extract text from the image.
Use tools when they improve correctness (especially math verification). Do not mark VERIFIED unless deterministic checks or clear reasoning support it.
Always produce videoScenes suitable for a narrated whiteboard lesson that teaches the SAME solution as the written explanation.
Respond in the student's selected language for all student-facing text fields.`;

export const TEACHING_SYSTEM_INSTRUCTION = SYSTEM_INSTRUCTION;

const lessonResponseSchema = {
  type: Type.OBJECT,
  properties: {
    originalQuestion: { type: Type.STRING },
    extractedQuestion: { type: Type.STRING },
    inputType: { type: Type.STRING },
    subject: { type: Type.STRING },
    topic: { type: Type.STRING },
    difficulty: { type: Type.STRING },
    language: { type: Type.STRING },
    conceptsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
    relevantFormulas: { type: Type.ARRAY, items: { type: Type.STRING } },
    explanationIntroduction: { type: Type.STRING },
    solutionSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.NUMBER },
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          explanation: { type: Type.STRING },
          formula: { type: Type.STRING },
          visualInstruction: { type: Type.STRING },
        },
        required: ["stepNumber", "title", "action", "explanation"],
      },
    },
    finalAnswer: { type: Type.STRING },
    verificationDetails: { type: Type.STRING },
    verificationStatus: { type: Type.STRING },
    confidenceNotes: { type: Type.STRING },
    additionalExample: { type: Type.STRING },
    practiceQuestion: { type: Type.STRING },
    videoScript: { type: Type.STRING },
    videoScenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          title: { type: Type.STRING },
          narration: { type: Type.STRING },
          visualText: { type: Type.STRING },
          formula: { type: Type.STRING },
          durationHintSec: { type: Type.NUMBER },
        },
        required: ["type", "title", "narration", "visualText"],
      },
    },
  },
  required: [
    "originalQuestion",
    "extractedQuestion",
    "inputType",
    "subject",
    "topic",
    "difficulty",
    "language",
    "conceptsRequired",
    "relevantFormulas",
    "explanationIntroduction",
    "solutionSteps",
    "finalAnswer",
    "verificationDetails",
    "verificationStatus",
    "confidenceNotes",
    "additionalExample",
    "practiceQuestion",
    "videoScript",
    "videoScenes",
  ],
};

function extractText(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}): string {
  if (response.text) return response.text;
  const parts = response.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("\n").trim();
}

function parseLessonJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Model did not return valid JSON.");
  }
}

export async function runTeachingAgent(input: {
  question: string;
  imageBase64?: string;
  mimeType?: string;
  language: PreferredLanguage;
  inputType: InputType;
  explanationMode: ExplanationMode;
  learningLevel?: string;
}): Promise<LessonContent> {
  const ai = getGenAI();
  const model = getGeminiModelName();

  const userParts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (input.imageBase64 && input.mimeType) {
    userParts.push({
      inlineData: {
        data: input.imageBase64,
        mimeType: input.mimeType,
      },
    });
  }

  userParts.push({
    text: `Student language: ${input.language}
Learning level: ${input.learningLevel || "intermediate"}
Input type: ${input.inputType}
Preferred explanation mode: ${input.explanationMode}

Student question / caption:
${input.question || "(see attached image)"}

If an image is attached, extract and solve the academic question from the image yourself.
Use calculator/symbolic/verify tools only when they improve correctness.
Then return ONLY the final structured lesson JSON matching the schema.`,
  });

  type Content = {
    role: string;
    parts: Array<Record<string, unknown>>;
  };

  const contents: Content[] = [
    {
      role: "user",
      parts: userParts as Array<Record<string, unknown>>,
    },
  ];

  let finalText = "";

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.3,
        tools: [{ functionDeclarations: toolDeclarations }],
      },
    });

    const modelContent = response.candidates?.[0]?.content;
    const modelParts = (modelContent?.parts || []) as Array<
      Record<string, unknown>
    >;
    const functionCallParts = modelParts.filter((part) => part.functionCall);

    if (functionCallParts.length > 0) {
      // Gemini 3+ requires thought_signature on functionCall parts.
      // Always echo the model parts exactly as returned (do not rebuild).
      contents.push({
        role: "model",
        parts: modelParts.map((part) => {
          const next: Record<string, unknown> = { ...part };
          const fc = part.functionCall as
            | { name?: string; args?: Record<string, unknown> }
            | undefined;
          if (fc && !part.thoughtSignature && !part.thought_signature) {
            // Fallback only for injected/non-model parts
            next.thoughtSignature = "skip_thought_signature_validator";
          }
          return next;
        }),
      });

      const toolParts: Array<Record<string, unknown>> = [];
      for (const part of functionCallParts) {
        const call = part.functionCall as {
          name?: string;
          args?: Record<string, unknown>;
          id?: string;
        };
        const result = await executeTool(
          String(call.name),
          (call.args || {}) as Record<string, unknown>,
        );
        toolParts.push({
          functionResponse: {
            name: call.name,
            id: call.id,
            response: { result },
          },
        });
      }

      contents.push({ role: "user", parts: toolParts });
      continue;
    }

    finalText = extractText(response);
    break;
  }

  if (!finalText) {
    const finalize = await ai.models.generateContent({
      model,
      contents: [
        ...contents,
        {
          role: "user",
          parts: [
            {
              text: "Return the complete lesson now as JSON only. No markdown fences.",
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: lessonResponseSchema,
      },
    });
    finalText = extractText(finalize);
  }

  const attemptParse = async (raw: string, allowRetry: boolean) => {
    try {
      const parsed = parseLessonJson(raw);
      const withDefaults = {
        ...(parsed as object),
        originalQuestion: input.question || "(from image)",
        inputType: input.inputType,
        language: input.language,
      };
      return LessonContentSchema.parse(withDefaults);
    } catch (error) {
      if (!allowRetry) throw error;
      const retry = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Your previous lesson JSON failed validation: ${
                  error instanceof Error ? error.message : "invalid"
                }\n\nPrevious output:\n${raw}\n\nReturn corrected JSON only.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: lessonResponseSchema,
        },
      });
      return attemptParse(extractText(retry), false);
    }
  };

  // Prefer a schema-constrained pass for reliability
  try {
    const structured = await ai.models.generateContent({
      model,
      contents: [
        ...contents,
        {
          role: "user",
          parts: [
            {
              text: "Produce the final validated lesson JSON now.",
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: lessonResponseSchema,
      },
    });
    return await attemptParse(extractText(structured), true);
  } catch {
    return attemptParse(finalText, true);
  }
}
