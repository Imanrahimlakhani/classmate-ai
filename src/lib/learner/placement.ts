import { Type } from "@google/genai";
import { getGenAI, getGeminiModelName } from "@/lib/gemini/client";
import { calculator } from "@/lib/gemini/tools";
import type { LearnerProfile } from "@/lib/learner/types";

export type PlacementQuestion = {
  id: string;
  prompt: string;
  expectedAnswer: string;
  difficulty: "easy" | "medium" | "hard";
  subject: string;
};

export type PlacementResult = {
  estimatedLevels: Record<string, string>;
  strengths: string[];
  gaps: string[];
  encouragement: string;
};

function extractText(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}): string {
  if (response.text) return response.text;
  const parts = response.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("\n").trim();
}

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("Placement model did not return JSON.");
  }
}

const questionsSchema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          prompt: { type: Type.STRING },
          expectedAnswer: { type: Type.STRING },
          difficulty: {
            type: Type.STRING,
            format: "enum",
            enum: ["easy", "medium", "hard"],
          },
          subject: { type: Type.STRING },
        },
        required: ["id", "prompt", "expectedAnswer", "difficulty", "subject"],
      },
    },
  },
  required: ["questions"],
};

const resultSchema = {
  type: Type.OBJECT,
  properties: {
    estimatedLevels: {
      type: Type.OBJECT,
      properties: {},
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
    encouragement: { type: Type.STRING },
  },
  required: ["estimatedLevels", "strengths", "gaps", "encouragement"],
};

export async function generatePlacementQuestions(input: {
  grade: string;
  hardSubjects: string[];
  language: string;
}): Promise<PlacementQuestion[]> {
  const subject = input.hardSubjects[0] || "Math";
  const ai = getGenAI();
  const model = getGeminiModelName();
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Create exactly 5 short adaptive placement questions for a Pakistani school student.
Grade: ${input.grade}
Focus subject: ${subject}
Language for prompts: ${input.language === "ur" ? "Urdu script" : "English"}
Start near grade level. Mix easy/medium/hard. Keep answers short (number or short phrase).
Return JSON only.`,
          },
        ],
      },
    ],
    config: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: questionsSchema,
      systemInstruction:
        "You write friendly kid placement quizzes. One clear question each. No trick questions.",
    },
  });

  const raw = parseJson(extractText(response)) as {
    questions?: PlacementQuestion[];
  };
  const questions = (raw.questions || []).slice(0, 5);
  if (questions.length < 3) {
    throw new Error("Could not generate enough placement questions.");
  }
  return questions;
}

export function gradePlacementAnswer(
  expectedAnswer: string,
  studentAnswer: string,
): boolean {
  const expected = expectedAnswer.trim().toLowerCase();
  const got = studentAnswer.trim().toLowerCase();
  if (!got) return false;
  if (got === expected) return true;
  if (expected.includes(got) || got.includes(expected)) return true;

  // Numeric tolerance via calculator when both look numeric.
  try {
    const e = Number(String(expected).replace(/[^\d.-]/g, ""));
    const g = Number(String(got).replace(/[^\d.-]/g, ""));
    if (Number.isFinite(e) && Number.isFinite(g)) {
      return Math.abs(e - g) < 1e-6;
    }
    const check = calculator(`${got}`);
    const exp = calculator(`${expected}`);
    if (
      typeof check.result === "number" &&
      typeof exp.result === "number"
    ) {
      return Math.abs(check.result - exp.result) < 1e-6;
    }
  } catch {
    // ignore
  }
  return false;
}

export async function summarizePlacement(input: {
  grade: string;
  subject: string;
  language: string;
  answers: Array<{
    prompt: string;
    expectedAnswer: string;
    studentAnswer: string;
    correct: boolean;
    difficulty: string;
  }>;
}): Promise<PlacementResult> {
  const ai = getGenAI();
  const model = getGeminiModelName();
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Summarize this placement check for encouragement (NOT a scary score).
Student grade: ${input.grade}
Subject focus: ${input.subject}
Answers:
${input.answers
  .map(
    (a, i) =>
      `${i + 1}. [${a.difficulty}] ${a.correct ? "✓" : "✗"} Q: ${a.prompt} | expected: ${a.expectedAnswer} | got: ${a.studentAnswer}`,
  )
  .join("\n")}

Return JSON with estimatedLevels (map subject→"Grade N" or "O Level"-style), strengths[], gaps[], encouragement (warm, kid-friendly, 1-2 sentences, no percentage scores).
Language for encouragement: ${input.language === "ur" ? "Urdu script" : "English"}.`,
          },
        ],
      },
    ],
    config: {
      temperature: 0.35,
      responseMimeType: "application/json",
      responseSchema: resultSchema,
      systemInstruction:
        "You are a cheerful coach. Celebrate strengths. Name one gentle next focus. Never shame.",
    },
  });

  const raw = parseJson(extractText(response)) as PlacementResult;
  return {
    estimatedLevels:
      raw.estimatedLevels && typeof raw.estimatedLevels === "object"
        ? (raw.estimatedLevels as Record<string, string>)
        : { [input.subject]: input.grade.replace("Class", "Grade") },
    strengths: Array.isArray(raw.strengths) ? raw.strengths.map(String) : [],
    gaps: Array.isArray(raw.gaps) ? raw.gaps.map(String) : [],
    encouragement:
      String(raw.encouragement || "").trim() ||
      "You're off to a great start — let's learn together!",
  };
}
