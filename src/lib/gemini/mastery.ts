import { Type } from "@google/genai";
import { generateWithFallback, getGeminiModelName } from "@/lib/gemini/client";
import {
  MasteryCheckResultSchema,
  type CheckQuestion,
  type LessonContent,
  type MasteryCheckResult,
} from "@/lib/schemas/lesson";

const MASTERY_SYSTEM = `You are ClassMate AI acting as a patient adaptive school teacher.

The student just finished a lesson. They answered a quick check question.
Your job is NOT to dump another full solution. Your job is to teach:

1. Decide if their answer is essentially correct (allow equivalent forms: 4, x=4, x = 4).
2. If correct: brief warm praise, confirm the concept, set masteryStatus to MASTERED, and set nextCheck to null.
3. If wrong: identify the likely misconception in one short phrase.
4. Then reteach the SAME idea in a DIFFERENT way (analogy, balance scale, reverse steps, smaller numbers) — not a copy of the original lesson.
5. Give one new nextCheck question targeting that misconception.
6. Set masteryStatus to LEARNING after a first miss, STRUGGLING if they clearly guessed or repeated a fundamental mix-up.

Tone: friendly teacher beside them. Short. Clear. Markdown OK. Real newlines, never literal \\n.
Do not reveal long hidden mark schemes. expectedAnswer on nextCheck is for grading only.`;

const masteryResponseSchema = {
  type: Type.OBJECT,
  properties: {
    isCorrect: { type: Type.BOOLEAN },
    feedback: { type: Type.STRING },
    misconception: { type: Type.STRING },
    reteach: { type: Type.STRING },
    masteryStatus: {
      type: Type.STRING,
      format: "enum",
      enum: ["MASTERED", "LEARNING", "STRUGGLING"],
    },
    nextCheck: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        prompt: { type: Type.STRING },
        expectedAnswer: { type: Type.STRING },
        conceptFocus: { type: Type.STRING },
        hint: { type: Type.STRING },
      },
      required: ["prompt", "expectedAnswer", "conceptFocus"],
    },
  },
  required: ["isCorrect", "feedback", "masteryStatus", "misconception", "reteach"],
};

function extractText(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}): string {
  if (response.text) return response.text;
  const parts = response.candidates?.[0]?.content?.parts || [];
  return parts
    .map((p) => p.text || "")
    .join("\n")
    .trim();
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Mastery model did not return valid JSON.");
  }
}

export async function runMasteryCheck(input: {
  lesson: LessonContent;
  check: CheckQuestion;
  studentAnswer: string;
  priorMisses?: number;
  learnerContext?: string;
}): Promise<MasteryCheckResult> {
  const model = getGeminiModelName();

  const prompt = `${input.learnerContext || ""}

Lesson topic: ${input.lesson.topic}
Subject: ${input.lesson.subject}
Teaching level: ${input.lesson.teachingLevel}
Language: ${input.lesson.language}
Concepts taught: ${(input.lesson.conceptsRequired || []).join(", ") || "n/a"}

Original student question:
${input.lesson.extractedQuestion}

Lesson final answer (context only):
${input.lesson.finalAnswer}

Check question asked:
${input.check.prompt}

Concept focus:
${input.check.conceptFocus}

Expected answer (for grading guidance):
${input.check.expectedAnswer}

Student's answer:
${input.studentAnswer.trim()}

Prior misses on this lesson check loop: ${input.priorMisses ?? 0}

Return ONLY the mastery JSON.`;

  // Soft JSON only — responseSchema has hung mastery checks in production.
  void masteryResponseSchema;
  const response = await generateWithFallback({
    model,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      systemInstruction: MASTERY_SYSTEM,
      temperature: 0.3,
      responseMimeType: "application/json",
      maxOutputTokens: 2048,
    },
  });

  const finalText = extractText(response);
  if (!finalText) {
    throw new Error("Mastery check returned empty response.");
  }

  const raw = parseJsonObject(finalText) as Record<string, unknown>;
  if (raw.nextCheck && typeof raw.nextCheck === "object") {
    const nc = raw.nextCheck as Record<string, unknown>;
    if (!String(nc.prompt || "").trim() || !String(nc.expectedAnswer || "").trim()) {
      raw.nextCheck = null;
    }
  } else {
    raw.nextCheck = raw.nextCheck ?? null;
  }

  if (raw.isCorrect === true) {
    raw.masteryStatus = "MASTERED";
    raw.reteach = String(raw.reteach || "");
    raw.misconception = String(raw.misconception || "");
    raw.nextCheck = null;
  } else {
    raw.masteryStatus =
      (input.priorMisses ?? 0) >= 1 ? "STRUGGLING" : "LEARNING";
    raw.reteach = String(
      raw.reteach ||
        "Let's look at this another way and keep both sides balanced.",
    );
    raw.misconception = String(raw.misconception || "concept mix-up");
    if (!raw.nextCheck) {
      raw.nextCheck = {
        prompt: `Try again: ${input.check.prompt}`,
        expectedAnswer: input.check.expectedAnswer,
        conceptFocus: input.check.conceptFocus,
        hint: input.check.hint || "",
      };
    }
  }

  return MasteryCheckResultSchema.parse(raw);
}
