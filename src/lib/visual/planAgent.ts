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
import {
  filterMismatchedNumberScenes,
  validateVisualPlan,
} from "@/lib/visual/validatePlan";

const SYSTEM = `You are ClassMate AI's explainer-video director (Khan Academy / Socratic style).

Return ONLY JSON: { "title": string, "subjectHint": string, "scenes": Scene[] }

Each Scene:
{
  "title": "≤6 words",
  "onScreen": "≤12 words total for the canvas (title/key number/formula only)",
  "narration": "2–3 spoken sentences — NEVER shown as a paragraph on the slide",
  "beats": [{ "atSec": 0, "focus": "optional" }],
  "visual": { "type": TEMPLATE, ...typed fields }
}

TEMPLATES (pick one per scene):
- equationSteps: { type, steps:[{ latex, op?:{kind,term,highlight[]} }] }
- balanceScale: { type, left:[latex], right:[latex], tilt:[number] }
- journalEntry: { type, heading?, rows:[{ date, particulars, lf, debit, credit }] }
- tAccount: { type, title, debits:[{label,amount}], credits:[{label,amount}] }
- calcTable: { type, heading?, rows:[{ label, amount, emphasize? }] }
- splitBar: { type, ratio, parts:[{ label, value, color? }] }
- pieSplit: { type, parts:[{ label, value:number, display, color? }] }
- processFlow: { type, nodes:[{ id,label,icon,x,y }], edges:[{from,to,label?}] }
- labeledDiagram: { type, illustration, labels:[{ text,x,y }] }
- graph: { type, xLabel, yLabel, points:[{x,y}] }
- keyIdea: { type, text, emoji? }
- mistakeAlert: { type, wrong, right }
- quiz: { type, question, options[], answer }  // must be LAST scene

Icons: sun,water,co2,o2,leaf,glucose,cell,chloroplast,arrow,coin,ledger,scale,car,generic

SUBJECT RULES:
- Accounting: MUST include journalEntry for each required entry AND calcTable with EVERY number (net income, insurance, adjusted, interest per partner, salary, residual, shares, final totals). End with a partner summary (splitBar side-by-side). Colors: Ali=#0284c7, Bilal=#f43f5e.
- Math / linear equations: MUST include balanceScale (tilt then level to 0) + equationSteps + a final check keyIdea. Expressions ON the pans. Use KaTeX latex without $ wrappers.
- Science (photosynthesis etc.): MUST include processFlow with real arrows (sun/water/CO2 → chloroplast → light reactions → ATP/NADPH → Calvin → glucose + O2). NEVER use accounting metaphors (ledger, journal, department) unless the student asked. Analogies only from learner interests, lightly.
- node.label must be a human phrase (e.g. "Chloroplast"), NEVER an icon key like "ledger" or "sun".
- First beat of every scene at atSec:0 so the canvas is never blank.
- Use ONLY numbers from the verified lesson. 6–10 scenes. Quiz last.
- onScreen must NOT repeat the full narration.`;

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
Question: ${lesson.extractedQuestion || lesson.originalQuestion}
Key ideas: ${keyIdeas || "(none)"}
Sections:
${sections}
Solution steps (SOURCE OF TRUTH for numbers):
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
    const response = await generateWithFallback({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Create an explainer-video plan JSON.
${extraInstruction}

${learnerContext || "Learner profile: not set yet."}

${lessonBrief(lesson)}

Return ONLY JSON (6–10 scenes). No markdown fences.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM,
        temperature: 0.35,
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
    raw.subjectHint = String(raw.subjectHint || lesson.subject || "");
    let plan = normalizeVisualPlan(raw);
    plan = filterMismatchedNumberScenes(plan, lesson);
    if (plan.scenes.length > 10) {
      plan = { ...plan, scenes: plan.scenes.slice(0, 10) };
    }
    console.info(
      `[visual:plan] OK ${jobTag} model=${model} location=${location} ms=${durationMs} scenes=${plan.scenes.length}`,
    );
    return plan;
  } catch (err) {
    console.error(
      `[visual:plan] FAIL ${jobTag} model=${model} location=${location} ms=${Date.now() - started}`,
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
      `Previous draft only had ${plan.scenes.length} scenes — expand to 7–9 scenes with correct templates.`,
      `${tag}:expand`,
    );
  }

  let issues = validateVisualPlan(plan, lesson);
  if (issues.length) {
    console.warn(
      `[visual:plan] quality gate issues:`,
      issues.map((i) => i.message).join("; "),
    );
    plan = await draftVisualPlanOnce(
      lesson,
      learnerContext,
      `QUALITY GATE FAILED. Fix these errors and re-plan once:\n${issues
        .map((i) => `- ${i.message}`)
        .join("\n")}`,
      `${tag}:repair`,
    );
    issues = validateVisualPlan(plan, lesson);
    if (issues.length) {
      console.warn(
        `[visual:plan] quality gate still soft-failing:`,
        issues.map((i) => i.code).join(","),
      );
    }
  }

  if (plan.scenes.length < 3) {
    throw new Error(`Visual plan too short (${plan.scenes.length} scenes).`);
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
  try {
    const response = await generateWithFallback({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Fix this equationSteps scene.
Failure: ${failureReason}
Lesson final answer: ${lesson.finalAnswer}
Broken JSON: ${JSON.stringify(scene)}
Return ONLY one scene object with type equationSteps.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction:
          "Repair algebra visual scenes. KaTeX without $. JSON only.",
        temperature: 0.2,
        responseMimeType: "application/json",
        maxOutputTokens: 2048,
      },
    });
    const text = extractText(response);
    if (!text) return null;
    return parseVisualScene(parseJsonObject(text));
  } catch (err) {
    console.error(`[visual:repair] FAIL location=${location}`, err);
    return null;
  }
}
