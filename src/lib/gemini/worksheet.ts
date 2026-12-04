import { Type } from "@google/genai";
import { generateWithFallback, getGeminiModelName } from "@/lib/gemini/client";
import {
  WorksheetExtractSchema,
  type WorksheetExtract,
} from "@/lib/schemas/worksheet";

const WORKSHEET_SYSTEM = `You are ClassMate AI scanning a student worksheet or homework page photo.

Extract EVERY distinct academic question / exercise on the page.
- Split multi-part items (1a, 1b) into separate questions when they can be solved independently.
- Preserve math as plain text or LaTeX ($...$).
- Do NOT solve anything.
- Do NOT invent questions that are not visible.
- If the page has only one question, return a single-item list.
- label should be short: "1", "1(a)", "Q2", etc.
- prompt should be the full question text the student needs explained.
- title: short worksheet title if printed, else "Homework worksheet".
- subject: best guess (Math, Physics, …).
- language: "en" or "ur" (or other ISO-ish code) for the dominant language on the page.`;

const worksheetSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subject: { type: Type.STRING },
    language: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          prompt: { type: Type.STRING },
        },
        required: ["label", "prompt"],
      },
    },
  },
  required: ["title", "subject", "language", "questions"],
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
    throw new Error("Worksheet scan did not return valid JSON.");
  }
}

export async function extractWorksheetQuestions(input: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
}): Promise<WorksheetExtract> {
  const model = getGeminiModelName();

  const response = await generateWithFallback({
    model,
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
            text: `Scan this worksheet image and list every question separately.
Student caption (optional): ${input.caption?.trim() || "(none)"}
Return ONLY the JSON.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: WORKSHEET_SYSTEM,
      temperature: 0.2,
      responseMimeType: "application/json",
      // Soft JSON only — deep responseSchema + large images has hung/OOM'd the
      // Node process under Turbopack. Cap output so scans finish reliably.
      maxOutputTokens: 4096,
    },
  });

  const text = extractText(response);
  if (!text) throw new Error("Worksheet scan returned an empty response.");

  const raw = parseJsonObject(text) as Record<string, unknown>;
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    throw new Error(
      "Could not find questions on that page. Try a clearer photo.",
    );
  }

  // Deduplicate near-identical prompts
  const seen = new Set<string>();
  const questions = (raw.questions as Array<Record<string, unknown>>)
    .map((q) => ({
      label: String(q.label || "Q").trim() || "Q",
      prompt: String(q.prompt || "").trim(),
    }))
    .filter((q) => q.prompt.length > 0)
    .filter((q) => {
      const key = q.prompt.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 40);

  if (!questions.length) {
    throw new Error("No readable questions found. Try another photo.");
  }

  return WorksheetExtractSchema.parse({
    title: String(raw.title || "Worksheet"),
    subject: String(raw.subject || "General"),
    language: String(raw.language || "en"),
    questions,
  });
}
