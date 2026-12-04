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
import { buildFallbackVisualPlan } from "@/lib/visual/fallbackPlan";
import {
  filterBannedSubjectScenes,
  plannerSubjectBlock,
  sceneViolatesSubjectRules,
  subjectBucket,
} from "@/lib/visual/subjectRules";

const SYSTEM = `You are ClassMate AI's explainer-video director (Khan Academy / Socratic style).

Return ONLY JSON: { "title": string, "subjectHint": string, "scenes": Scene[] }

Each Scene:
{
  "title": "≤6 words — human phrase from the lesson, NEVER an icon key like ledger/scale/sun",
  "onScreen": "≤12 words total for the canvas (title/key number/formula only)",
  "narration": "2–3 spoken sentences — NEVER shown as a paragraph on the slide",
  "beats": [{ "atSec": 0, "focus": "optional" }],
  "visual": { "type": TEMPLATE, ...typed fields }
}

TEMPLATES (pick one per scene):
- equationSteps: { type, steps:[{ latex, op?:{kind,term,highlight[]} }] }
- balanceScale: { type, left:[latex], right:[latex], tilt:[number] }  // tilt 0 = balanced; every algebra step ends balanced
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

Icons (visual.icon ONLY — never put these strings in title/onScreen/label): sun,water,co2,o2,leaf,glucose,cell,chloroplast,arrow,coin,ledger,scale,car,generic

SUBJECT RULES (the user message states SUBJECT=… — obey it):
- Accounting: journalEntry + calcTable with EVERY number. Summary "Profit ratio 3:2". Ali=#0284c7 Bilal=#f43f5e. Final Ali 74,000 / Bilal 70,000 when that problem.
- Math / linear equations: balanceScale (both pans always show current LHS/RHS; every step is balanced — short tilt then re-level) + equationSteps + check scene "-3 = -3 ✓" + final keyIdea with "x = 1" big. KaTeX latex without $ wrappers. BANNED: ledger, journal, debit, credit, audit, capital, reconcile, balance sheet.
- Science: processFlow/labeledDiagram. BANNED accounting vocabulary (ledger, journal, debit, credit, audit, capital, reconcile, balance sheet). Student interests = at most ONE light example, never the whole framing.
- node.label must be a human phrase (e.g. "Chloroplast"), NEVER an icon key.
- First beat of every scene at atSec:0. Use ONLY numbers from the verified lesson. 6–10 scenes. Quiz last.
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

function postFilterPlan(
  plan: VisualLessonPlan,
  lesson: LessonContent,
): VisualLessonPlan {
  let next = filterMismatchedNumberScenes(plan, lesson);
  next = filterBannedSubjectScenes(next, lesson);
  const bucket = subjectBucket(lesson);
  // Drop any remaining title/icon leaks scene-by-scene after filter
  next = {
    ...next,
    scenes: next.scenes.filter((s) => !sceneViolatesSubjectRules(s, bucket)),
  };
  if (next.scenes.length > 10) {
    next = { ...next, scenes: next.scenes.slice(0, 10) };
  }
  return next;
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
${plannerSubjectBlock(lesson)}
${extraInstruction}

${learnerContext || "Learner profile: not set yet. Interests: use at most one light example if helpful."}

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
    plan = postFilterPlan(plan, lesson);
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

/**
 * Plan a visual lesson. Always returns ≥3 scenes (guaranteed fallback).
 */
export async function planVisualLesson(
  lesson: LessonContent,
  learnerContext?: string,
): Promise<VisualLessonPlan> {
  const tag = `topic=${lesson.topic?.slice(0, 40) || "?"}`;
  let plan: VisualLessonPlan | null = null;
  let lastIssues: string[] = [];

  try {
    plan = await draftVisualPlanOnce(lesson, learnerContext, "", tag);

    if (plan.scenes.length < 6) {
      plan = await draftVisualPlanOnce(
        lesson,
        learnerContext,
        `Previous draft only had ${plan.scenes.length} scenes — expand to 7–9 scenes with correct templates.`,
        `${tag}:expand`,
      );
    }

    let issues = validateVisualPlan(plan, lesson);
    if (issues.length || plan.scenes.length < 3) {
      lastIssues = issues.map((i) => i.message);
      if (plan.scenes.length < 3) {
        lastIssues.push(
          `Too few scenes after validation (${plan.scenes.length}).`,
        );
      }
      console.warn(`[visual:plan] quality gate issues:`, lastIssues.join("; "));
      plan = await draftVisualPlanOnce(
        lesson,
        learnerContext,
        `QUALITY GATE FAILED. Fix these errors and re-plan once:\n${lastIssues
          .map((m) => `- ${m}`)
          .join("\n")}`,
        `${tag}:repair`,
      );
      plan = postFilterPlan(plan, lesson);
      issues = validateVisualPlan(plan, lesson);
      if (issues.length) {
        console.warn(
          `[visual:plan] quality gate still soft-failing:`,
          issues.map((i) => i.code).join(","),
        );
      }
    }
  } catch (err) {
    console.warn(`[visual:plan] draft failed — using fallback`, err);
    plan = null;
  }

  if (!plan || plan.scenes.length < 3) {
    console.warn(
      `[visual:plan] FALLBACK scenes=${plan?.scenes.length ?? 0} issues=${lastIssues.join(",") || "none"}`,
    );
    plan = buildFallbackVisualPlan(lesson);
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
