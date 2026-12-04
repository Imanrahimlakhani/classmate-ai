import {
  generateWithFallback,
  getStrongModel,
  resolveLocation,
  friendlyAiError,
} from "@/lib/ai/model";
import {
  normalizeVisualPlan,
  parseVisualScene,
  type VisualLessonPlan,
  type VisualScene,
} from "@/lib/schemas/visualLesson";
import type { LessonContent } from "@/lib/schemas/lesson";

const SYSTEM = `You are ClassMate AI's visual lesson director.
Turn a verified written lesson into a short animated visual lesson.
When a LEARNER PROFILE is provided, match that student (nickname, level, language, interests).

Rules:
- Use ONLY facts from the verified lesson. Do not invent math/science facts.
- 6–10 scenes total (never fewer than 6, never more than 10). Prefer 7–8.
- Arc: hook → definitions/setup → worked steps (multiple scenes) → tip/mistake → recap (key_point) → quiz last.
- Mix visuals: equation_steps for algebra/accounts math, diagram for processes, key_point for big ideas, quiz at end.
- Narration: 2–3 clear sentences per scene, in the lesson language.
  - If language is "ur": Urdu script (نستعلیق), not Roman Urdu.
- For equation_steps: KaTeX-ready latex (no $ wrappers). Include op when a term moves.
- For diagram: nodes with x,y in 0–100; edges with short labels.
- For quiz: 3–4 options; answer must exactly match one option.
- Keep each scene speakable in ~12–18 seconds.
- Return ONLY valid JSON: { "title": string, "scenes": Scene[] }
  Scene = { "narration": string, "visual": Visual }
  Visual.type is one of: equation_steps | diagram | key_point | quiz`;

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
    .slice(0, 8)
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
Sections:
${sections}
Solution steps:
${steps}
Final answer: ${lesson.finalAnswer}
Formulas: ${(lesson.relevantFormulas || []).join(" ; ")}`;
}

async function draftVisualPlanOnce(
  lesson: LessonContent,
  learnerContext: string | undefined,
  extraInstruction: string,
  jobTag: string,
): Promise<VisualLessonPlan> {
  const model = getStrongModel();
  const location = resolveLocation();
  const started = Date.now();
  console.info(
    `[visual:plan] START ${jobTag} model=${model} location=${location}`,
  );

  try {
    // No responseSchema / thinkingConfig — gemini-3.5-flash @ global is unreliable
    // with deep nested JSON schemas and can hang or truncate. Plain JSON mime is enough.
    const response = await generateWithFallback({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Create a visual lesson plan JSON from this verified lesson.
${extraInstruction}

${learnerContext || "Learner profile: not set yet."}

${lessonBrief(lesson)}

Return ONLY JSON with title + scenes (6–10 scenes). No markdown fences.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.4,
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    });

    const text = extractText(response);
    const durationMs = Date.now() - started;
    console.info(
      `[visual:plan] RAW ${jobTag} model=${model} location=${location} ms=${durationMs} chars=${text.length}`,
    );
    if (!text) throw new Error("Visual plan was empty.");
    const raw = parseJsonObject(text) as Record<string, unknown>;
    raw.language = lesson.language === "ur" ? "ur" : "en";
    const plan = normalizeVisualPlan(raw);
    console.info(
      `[visual:plan] OK ${jobTag} model=${model} location=${location} ms=${durationMs} scenes=${plan.scenes.length}`,
    );
    return plan;
  } catch (err) {
    const durationMs = Date.now() - started;
    console.error(
      `[visual:plan] FAIL ${jobTag} model=${model} location=${location} ms=${durationMs}`,
      err,
    );
    throw new Error(friendlyAiError(err));
  }
}

export async function planVisualLesson(
  lesson: LessonContent,
  learnerContext?: string,
): Promise<VisualLessonPlan> {
  const tag = `topic=${lesson.topic?.slice(0, 40) || "?"}`;
  let plan = await draftVisualPlanOnce(lesson, learnerContext, "", tag);
  if (plan.scenes.length < 6) {
    plan = await draftVisualPlanOnce(
      lesson,
      learnerContext,
      `Previous draft only had ${plan.scenes.length} scenes — expand to at least 7 scenes that teach the full topic.`,
      `${tag}:expand`,
    );
  }
  if (plan.scenes.length < 6) {
    throw new Error(
      `Visual plan too short (${plan.scenes.length} scenes). Need 6–10.`,
    );
  }
  // Cap at 10 for latency budget (<2 min end-to-end with TTS).
  if (plan.scenes.length > 10) {
    plan = { ...plan, scenes: plan.scenes.slice(0, 10) };
  }
  return plan;
}

export async function repairEquationScene(
  scene: VisualScene,
  failureReason: string,
  lesson: LessonContent,
): Promise<VisualScene | null> {
  const model = getStrongModel();
  const location = resolveLocation();
  const started = Date.now();
  console.info(
    `[visual:repair] START model=${model} location=${location}`,
  );
  try {
    const response = await generateWithFallback({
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
          "You repair algebra visual scenes. Keep narration clear. KaTeX latex without $ wrappers. Return JSON only.",
        temperature: 0.2,
        responseMimeType: "application/json",
        maxOutputTokens: 2048,
      },
    });

    const text = extractText(response);
    console.info(
      `[visual:repair] OK model=${model} location=${location} ms=${Date.now() - started}`,
    );
    if (!text) return null;
    try {
      return parseVisualScene(parseJsonObject(text));
    } catch {
      return null;
    }
  } catch (err) {
    console.error(
      `[visual:repair] FAIL model=${model} location=${location} ms=${Date.now() - started}`,
      err,
    );
    return null;
  }
}
