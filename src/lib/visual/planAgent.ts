import { Type } from "@google/genai";
import { getGenAI, getGeminiModelName } from "@/lib/gemini/client";
import {
  normalizeVisualPlan,
  parseVisualScene,
  type VisualLessonPlan,
  type VisualScene,
} from "@/lib/schemas/visualLesson";
import type { LessonContent } from "@/lib/schemas/lesson";

const SYSTEM = `You are ClassMate AI's visual lesson director.
Turn a verified written lesson into a complete animated visual lesson for a patient teacher.
When a LEARNER PROFILE is provided, match that student's nickname, level, language/script, interests, and learning style (not a generic 12-year-old).

Rules:
- Use ONLY facts from the verified lesson. Do not invent new math or science facts.
- Explain like a patient teacher: warm, clear, one idea per scene — but cover the WHOLE topic, not a highlight reel.
- 10–16 scenes total (never fewer than 10). Prefer closer to 14 when the written lesson has many sections or steps.
- Map every written section / solution step into at least one scene. Do not skip definitions, adjustments, worked numbers, or the final answer.
- Arc: hook → prerequisites/definitions → worked explanation (multiple scenes) → common mistake or tip → recap (key_point) → quiz.
- End with a short recap (key_point) and then a quiz (exactly one quiz, last scene).
- Mix visuals: equation_steps for algebra/accounts math, diagram for processes/cycles/relations, key_point for big ideas, quiz at the end.
- Narration: 2–4 clear sentences per scene (enough to teach, not just label), in the lesson language.
  - If language is "ur": write narration in Urdu script (نستعلیق), not Roman Urdu.
- For equation_steps: each step.latex should be KaTeX-ready (no $ wrappers). Include op when a term moves/changes, with highlight terms. Prefer several equation_steps scenes over cramming every step into one.
- For diagram: place nodes with x,y in 0–100; use sensible icons; edges with short labels.
- For quiz: 3–4 options; answer must exactly match one option; test a core idea from the lesson.
- Keep each scene speakable in roughly 15–22 seconds (not tiny 1-liners).`;

const visualSceneSchema = {
  type: Type.OBJECT,
  properties: {
    narration: { type: Type.STRING },
    visual: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          format: "enum",
          enum: ["equation_steps", "diagram", "key_point", "quiz"],
        },
        steps: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              latex: { type: Type.STRING },
              note: { type: Type.STRING },
              op: {
                type: Type.OBJECT,
                properties: {
                  kind: {
                    type: Type.STRING,
                    format: "enum",
                    enum: [
                      "subtract",
                      "add",
                      "divide",
                      "multiply",
                      "combine",
                      "move",
                    ],
                  },
                  term: { type: Type.STRING },
                  highlight: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
              },
            },
            required: ["latex"],
          },
        },
        nodes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING },
              icon: {
                type: Type.STRING,
                format: "enum",
                enum: [
                  "sun",
                  "water",
                  "co2",
                  "o2",
                  "leaf",
                  "glucose",
                  "cell",
                  "arrow",
                  "generic",
                ],
              },
              x: { type: Type.NUMBER },
              y: { type: Type.NUMBER },
              color: { type: Type.STRING },
            },
            required: ["id", "label", "icon", "x", "y"],
          },
        },
        edges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              from: { type: Type.STRING },
              to: { type: Type.STRING },
              label: { type: Type.STRING },
            },
            required: ["from", "to"],
          },
        },
        caption: { type: Type.STRING },
        text: { type: Type.STRING },
        emoji: { type: Type.STRING },
        question: { type: Type.STRING },
        options: { type: Type.ARRAY, items: { type: Type.STRING } },
        answer: { type: Type.STRING },
      },
      required: ["type"],
    },
  },
  required: ["narration", "visual"],
};

const planResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    scenes: {
      type: Type.ARRAY,
      items: visualSceneSchema,
    },
  },
  required: ["title", "scenes"],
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
    throw new Error("Visual plan model did not return valid JSON.");
  }
}

function lessonBrief(lesson: LessonContent): string {
  const sections = (lesson.sections || [])
    .map((s) => `## ${s.heading}\n${s.body}`)
    .join("\n\n");
  const steps = (lesson.solutionSteps || [])
    .map(
      (s) =>
        `${s.stepNumber}. ${s.title}: ${s.action} — ${s.explanation}${
          s.formula ? ` [${s.formula}]` : ""
        }`,
    )
    .join("\n");
  const keyIdeas = (lesson.keyIdeas || []).filter(Boolean).join(" | ");
  return `Subject: ${lesson.subject}
Topic: ${lesson.topic}
Language: ${lesson.language}
Difficulty: ${lesson.difficulty}
Question: ${lesson.extractedQuestion || lesson.originalQuestion}
Introduction: ${lesson.explanationIntroduction || ""}
Key ideas: ${keyIdeas || "(none)"}
Sections (cover ALL of these in the visual):
${sections}
Solution steps (each should appear in the visual where relevant):
${steps}
Final answer: ${lesson.finalAnswer}
Formulas: ${(lesson.relevantFormulas || []).join(" ; ")}
Additional example: ${lesson.additionalExample || "(none)"}`;
}

async function draftVisualPlanOnce(
  lesson: LessonContent,
  learnerContext: string | undefined,
  extraInstruction: string,
): Promise<VisualLessonPlan> {
  const ai = getGenAI();
  const model = getGeminiModelName();
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Create a COMPLETE visual lesson plan JSON from this verified lesson.
Cover every section and solution step — do not summarize the topic into a few slides.
${extraInstruction}

${learnerContext || "Learner profile: not set yet."}

${lessonBrief(lesson)}

Return ONLY the plan JSON with title + scenes (10–16 scenes required).`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM,
      temperature: 0.45,
      responseMimeType: "application/json",
      responseSchema: planResponseSchema,
    },
  });

  const text = extractText(response);
  if (!text) throw new Error("Visual plan was empty.");
  const raw = parseJsonObject(text) as Record<string, unknown>;
  raw.language = lesson.language === "ur" ? "ur" : "en";
  return normalizeVisualPlan(raw);
}

export async function planVisualLesson(
  lesson: LessonContent,
  learnerContext?: string,
): Promise<VisualLessonPlan> {
  let plan = await draftVisualPlanOnce(lesson, learnerContext, "");
  if (plan.scenes.length < 10) {
    plan = await draftVisualPlanOnce(
      lesson,
      learnerContext,
      `Previous draft only had ${plan.scenes.length} scenes — too short. Expand to at least 12 scenes that teach the full topic step-by-step.`,
    );
  }
  if (plan.scenes.length < 10) {
    throw new Error(
      `Visual plan too short (${plan.scenes.length} scenes). Need 10–16 for full topic coverage.`,
    );
  }
  return plan;
}

export async function repairEquationScene(
  scene: VisualScene,
  failureReason: string,
  lesson: LessonContent,
): Promise<VisualScene | null> {
  const ai = getGenAI();
  const model = getGeminiModelName();
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Fix this equation_steps scene so consecutive steps are algebraically equivalent and consistent with the lesson final answer.

Failure: ${failureReason}
Lesson final answer: ${lesson.finalAnswer}
Broken scene JSON:
${JSON.stringify(scene)}

Return ONLY one scene object: { narration, visual: { type:"equation_steps", steps:[...] } }`,
          },
        ],
      },
    ],
    config: {
      systemInstruction:
        "You repair algebra visual scenes. Keep narration kid-friendly. KaTeX latex without $ wrappers. Return JSON only.",
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: visualSceneSchema,
    },
  });

  const text = extractText(response);
  if (!text) return null;
  try {
    return parseVisualScene(parseJsonObject(text));
  } catch {
    return null;
  }
}
