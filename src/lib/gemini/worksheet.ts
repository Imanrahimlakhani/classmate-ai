import { generateWithFallback, getGeminiModelName } from "@/lib/gemini/client";
import {
  WorksheetExtractSchema,
  type WorksheetExtract,
} from "@/lib/schemas/worksheet";

const WORKSHEET_SYSTEM = `You are ClassMate AI scanning a student worksheet or homework page photo.

Extract EVERY distinct academic question / exercise on the page — any subject (grammar, English, math, science, accounting, etc.).

Include:
- Numbered items (1, 2, 3… or 1a / 1b)
- Fill-in-the-blank / cloze (rewrite the blank as an explicit question)
- Multiple choice (include the stem + choices in the prompt)
- Underlined / circled words tasks, rewriting, matching, short answers
- Non-math subjects: treat each exercise as a question even without numbers

Rules:
- Split multi-part items when they can be solved independently.
- Preserve math as plain text or LaTeX ($...$).
- Do NOT solve anything. Do NOT invent questions that are not visible.
- If the page has only one exercise, return a single-item list.
- label: short ("1", "1(a)", "Q2", "A", …)
- prompt: the FULL text the student needs explained (include blanks/options).
- title: printed title if any, else "Homework worksheet".
- subject: best guess (Grammar, English, Math, …).
- language: "en" or "ur" (or other) for the dominant language.

Return JSON: { title, subject, language, questions:[{label,prompt}] }`;

const RETRY_SYSTEM = `You previously failed to list questions from a worksheet image.
Look again carefully. Grammar worksheets, fill-in-the-blanks, MCQs, and numbered English exercises ALL count as questions.
Return at least one question if ANY instructional item is visible.
Return ONLY JSON: { "title", "subject", "language", "questions":[{ "label", "prompt" }] }.`;

export class WorksheetExtractError extends Error {
  status: number;
  rawModelOutput?: string;
  constructor(message: string, status = 422, rawModelOutput?: string) {
    super(message);
    this.name = "WorksheetExtractError";
    this.status = status;
    this.rawModelOutput = rawModelOutput;
  }
}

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
    throw new WorksheetExtractError(
      "Worksheet scan did not return valid JSON.",
      422,
      text.slice(0, 2000),
    );
  }
}

function normalizeQuestions(raw: Record<string, unknown>) {
  const seen = new Set<string>();
  const list = Array.isArray(raw.questions) ? raw.questions : [];
  return (list as Array<Record<string, unknown>>)
    .map((q) => ({
      label: String(q.label || "Q").trim() || "Q",
      prompt: String(q.prompt || q.question || q.text || "").trim(),
    }))
    .filter((q) => q.prompt.length > 2)
    .filter((q) => {
      const key = q.prompt.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 40);
}

async function callExtract(input: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
  system: string;
  userExtra: string;
}): Promise<{ text: string; questions: ReturnType<typeof normalizeQuestions>; raw: Record<string, unknown> }> {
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
            text: `${input.userExtra}
Student caption (optional): ${input.caption?.trim() || "(none)"}
Return ONLY the JSON.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: input.system,
      temperature: 0.2,
      responseMimeType: "application/json",
      maxOutputTokens: 4096,
    },
  });

  const text = extractText(response);
  if (!text) {
    throw new WorksheetExtractError("Worksheet scan returned an empty response.", 422);
  }
  const raw = parseJsonObject(text) as Record<string, unknown>;
  return { text, raw, questions: normalizeQuestions(raw) };
}

export async function extractWorksheetQuestions(input: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
}): Promise<WorksheetExtract> {
  let firstText = "";
  try {
    const first = await callExtract({
      ...input,
      system: WORKSHEET_SYSTEM,
      userExtra:
        "Scan this worksheet image and list every question/exercise separately. Include grammar, fill-in-the-blank, MCQ, and numbered items.",
    });
    firstText = first.text;
    if (first.questions.length) {
      return WorksheetExtractSchema.parse({
        title: String(first.raw.title || "Worksheet"),
        subject: String(first.raw.subject || "General"),
        language: String(first.raw.language || "en"),
        questions: first.questions,
      });
    }
  } catch (err) {
    if (err instanceof WorksheetExtractError) {
      firstText = err.rawModelOutput || firstText;
    } else {
      throw err;
    }
  }

  console.warn(
    "[worksheet] first pass empty — retrying. raw=",
    firstText.slice(0, 1500),
  );

  const retry = await callExtract({
    ...input,
    system: RETRY_SYSTEM,
    userExtra:
      "STRICT RETRY: Extract every visible exercise as a question. Grammar worksheets count. If you see sentences with blanks or numbered tasks, list them.",
  });

  if (!retry.questions.length) {
    console.error("[worksheet] no questions after retry. raw=", retry.text.slice(0, 2000));
    throw new WorksheetExtractError(
      "Could not find questions on that page. Try a clearer photo of the exercises.",
      422,
      retry.text.slice(0, 2000),
    );
  }

  return WorksheetExtractSchema.parse({
    title: String(retry.raw.title || "Worksheet"),
    subject: String(retry.raw.subject || "General"),
    language: String(retry.raw.language || "en"),
    questions: retry.questions,
  });
}
