import { Type } from "@google/genai";
import { getGenAI } from "@/lib/gemini/client";
import { getStrongModel } from "@/lib/agents/models";
import { executeTool, toolDeclarations } from "@/lib/gemini/tools";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";
import { MAX_TOOL_ITERATIONS } from "@/lib/config";
import type { PreferredLanguage } from "@/lib/types";
import type { AgentProgressHandler } from "@/lib/agent/progress";
import type { LessonContent } from "@/lib/schemas/lesson";
import { normalizeLessonContent } from "@/lib/schemas/lesson";

const ANSWER_ONLY_PROMPT = `You are ClassMate AI in Tell Answer mode.
Solve the student's problem and return ONLY the final answer — no teaching, no steps, no long explanation.

Rules:
- Use calculator / symbolic_math tools when helpful.
- Prefer the shortest correct final answer (numbers + units if needed).
- If the question has multiple parts, put each part's answer clearly on its own line.
- Do NOT invent facts. If the image/question is unreadable, say so briefly in finalAnswer.
- Return JSON only with keys: subject, topic, extractedQuestion, finalAnswer.`;

type AnswerPayload = {
  subject: string;
  topic: string;
  extractedQuestion: string;
  finalAnswer: string;
};

function coerceAnswer(raw: unknown, fallbackQuestion: string): AnswerPayload {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    subject: String(obj.subject || "General").trim() || "General",
    topic: String(obj.topic || "Quick answer").trim() || "Quick answer",
    extractedQuestion:
      String(obj.extractedQuestion || fallbackQuestion).trim() ||
      fallbackQuestion ||
      "Question",
    finalAnswer:
      String(obj.finalAnswer || "").trim() ||
      "I couldn't determine a clear answer. Try Explain mode.",
  };
}

export async function solveAnswerOnly(input: {
  question: string;
  imageBase64?: string;
  mimeType?: string;
  language: PreferredLanguage;
  inputType: "TEXT" | "CAMERA" | "UPLOAD";
  learnerContext?: string;
  onProgress?: AgentProgressHandler;
}): Promise<LessonContent> {
  const ai = getGenAI();
  const report = input.onProgress;

  report?.({
    type: "status",
    message: "Finding the answer…",
  });
  report?.({
    type: "step",
    id: "understand",
    status: "active",
    detail: input.imageBase64
      ? "Reading your homework photo…"
      : "Reading the problem…",
  });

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
    text: `${input.learnerContext || ""}

Language: ${input.language}
Input type: ${input.inputType}
Problem:
${input.question || "(see attached image)"}

Return ONLY JSON: subject, topic, extractedQuestion, finalAnswer.`,
  });

  type Content = { role: string; parts: Array<Record<string, unknown>> };
  const contents: Content[] = [
    { role: "user", parts: userParts as Array<Record<string, unknown>> },
  ];

  let finalText = "";

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    const response = await ai.models.generateContent({
      model: getStrongModel(),
      contents,
      config: {
        systemInstruction: ANSWER_ONLY_PROMPT,
        temperature: 0.15,
        tools: [{ functionDeclarations: toolDeclarations }],
      },
    });

    const modelContent = response.candidates?.[0]?.content;
    const modelParts = (modelContent?.parts || []) as Array<
      Record<string, unknown>
    >;
    const functionCallParts = modelParts.filter((part) => part.functionCall);

    if (functionCallParts.length > 0) {
      if (i === 0) {
        report?.({
          type: "step",
          id: "understand",
          status: "completed",
        });
        report?.({
          type: "step",
          id: "solve",
          status: "active",
          detail: "Checking the maths…",
        });
      }
      contents.push({
        role: "model",
        parts: modelParts.map((part) => {
          const next: Record<string, unknown> = { ...part };
          if (
            part.functionCall &&
            !part.thoughtSignature &&
            !part.thought_signature
          ) {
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
        };
        const toolName = String(call.name || "tool");
        const args = (call.args || {}) as Record<string, unknown>;
        let result: unknown;
        try {
          result = await executeTool(toolName, args);
        } catch (err) {
          result = {
            error: err instanceof Error ? err.message : "Tool failed",
          };
        }
        toolParts.push({
          functionResponse: {
            name: toolName,
            response: { result },
          },
        });
      }
      contents.push({ role: "user", parts: toolParts });
      continue;
    }

    finalText = extractModelText(response);
    if (!finalText) {
      contents.push({ role: "model", parts: modelParts });
      contents.push({
        role: "user",
        parts: [
          {
            text: "Return JSON only now: subject, topic, extractedQuestion, finalAnswer.",
          },
        ],
      });
      const locked = await ai.models.generateContent({
        model: getStrongModel(),
        contents,
        config: {
          systemInstruction: ANSWER_ONLY_PROMPT,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              topic: { type: Type.STRING },
              extractedQuestion: { type: Type.STRING },
              finalAnswer: { type: Type.STRING },
            },
            required: [
              "subject",
              "topic",
              "extractedQuestion",
              "finalAnswer",
            ],
          },
        },
      });
      finalText = extractModelText(locked);
    }
    break;
  }

  report?.({
    type: "step",
    id: "solve",
    status: "completed",
    detail: "Answer ready.",
  });
  report?.({
    type: "step",
    id: "explain",
    status: "completed",
    detail: "Tell Answer — no long explanation.",
  });

  let payload: AnswerPayload;
  try {
    payload = coerceAnswer(parseJsonObject(finalText), input.question);
  } catch {
    payload = coerceAnswer({}, input.question);
  }

  return normalizeLessonContent({
    originalQuestion: input.question,
    extractedQuestion: payload.extractedQuestion,
    inputType: input.inputType,
    subject: payload.subject,
    topic: payload.topic,
    difficulty: "intermediate",
    teachingLevel: "middle",
    language: input.language,
    conceptsRequired: [],
    relevantFormulas: [],
    explanationIntroduction: "",
    sections: [
      {
        heading: "Answer",
        body: payload.finalAnswer,
      },
    ],
    solutionSteps: [
      {
        stepNumber: 1,
        title: "Final answer",
        action: "Report the result",
        explanation: payload.finalAnswer,
      },
    ],
    finalAnswer: payload.finalAnswer,
    verificationDetails: "",
    verificationStatus: "PARTIALLY_VERIFIED",
    confidenceNotes: "Tell Answer mode — answer only, no full explanation.",
    videoScript: `The answer is: ${payload.finalAnswer}`,
    videoScenes: [
      {
        type: "QUESTION",
        title: "Question",
        narration: payload.extractedQuestion.slice(0, 200),
        visualText: payload.extractedQuestion.slice(0, 120),
      },
      {
        type: "ENDING",
        title: "Answer",
        narration: payload.finalAnswer.slice(0, 200),
        visualText: payload.finalAnswer.slice(0, 120),
      },
      {
        type: "SUMMARY",
        title: "Done",
        narration: "That's the answer.",
        visualText: "Done",
      },
    ],
    mode: "answer",
    keyIdeas: ["Answer only — switch to Explain for the full lesson."],
  });
}
