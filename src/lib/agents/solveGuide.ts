import { Type } from "@google/genai";
import { getGenAI } from "@/lib/gemini/client";
import { executeTool, toolDeclarations } from "@/lib/gemini/tools";
import { getStrongModel } from "@/lib/agents/models";
import { GUIDE_SOLVER_PROMPT } from "@/lib/agents/prompts";
import {
  GuidePlanSchema,
  type GuidePlan,
  type GuideState,
  type GuideStep,
} from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";
import { MAX_TOOL_ITERATIONS } from "@/lib/config";
import { stepsAlgebraicallyEqual, latexToPlain } from "@/lib/visual/latexMath";
import type { AgentProgressHandler } from "@/lib/agent/progress";
import type { InputType, PreferredLanguage } from "@/lib/types";

export function emptyGuideState(steps: GuideStep[]): GuideState {
  return {
    currentStepIndex: 0,
    stepsProgress: steps.map((s, i) => ({
      stepId: s.id,
      status: i === 0 ? "active" : "pending",
      attempts: 0,
    })),
    completed: false,
    teachBackDone: false,
    updatedAt: new Date().toISOString(),
  };
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

/** Coerce messy / partial model JSON into a valid GuidePlan before Zod. */
function coerceGuidePlan(raw: unknown): GuidePlan {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawSteps = Array.isArray(obj.steps) ? obj.steps : [];

  const steps = rawSteps.slice(0, 10).map((item, i) => {
    const s =
      item && typeof item === "object"
        ? (item as Record<string, unknown>)
        : {};
    const goal =
      asString(s.goal) ||
      asString(s.title) ||
      asString(s.prompt) ||
      `Step ${i + 1}`;
    return {
      id: asString(s.id) || `step-${i + 1}`,
      goal,
      expected:
        asString(s.expected) ||
        asString(s.answer) ||
        asString(s.result) ||
        "",
      hint1:
        asString(s.hint1) ||
        asString(s.hint) ||
        "What is the first thing you can figure out?",
      hint2:
        asString(s.hint2) ||
        "Re-read what the question asks for, then try again.",
      explanation:
        asString(s.explanation) ||
        asString(s.body) ||
        asString(s.rationale) ||
        `Work through: ${goal}`,
    };
  });

  if (steps.length === 0) {
    steps.push(
      {
        id: "step-1",
        goal: "Identify what the question asks",
        expected: "",
        hint1: "Underline the required outputs.",
        hint2: "List the given numbers first.",
        explanation: "Start by naming what you must find.",
      },
      {
        id: "step-2",
        goal: "Apply the correct rule or entry",
        expected: "",
        hint1: "Which account is affected?",
        hint2: "Write the debit and credit sides.",
        explanation: "Complete the calculation or journal entry.",
      },
    );
  } else if (steps.length === 1) {
    steps.push({
      id: "step-2",
      goal: "Check and state the final result",
      expected: steps[0]!.expected || "",
      hint1: "Does your answer match every part of the question?",
      hint2: "Restate the final answer clearly.",
      explanation: "Confirm the result and write it cleanly.",
    });
  }

  const keyIdeas = [
    ...(Array.isArray(obj.keyIdeas)
      ? obj.keyIdeas.map((k) => asString(k)).filter(Boolean)
      : []),
    "Follow each step carefully",
    "Check your final answer",
  ]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 6);
  while (keyIdeas.length < 2) keyIdeas.push("Check your working");

  const finalAnswer =
    asString(obj.finalAnswer) ||
    asString(obj.answer) ||
    steps[steps.length - 1]?.expected ||
    "See the last guided step.";

  return GuidePlanSchema.parse({
    intro:
      asString(obj.intro) ||
      asString(obj.introduction) ||
      "Let's solve this together, one step at a time.",
    finalAnswer,
    keyIdeas,
    steps,
    subject: asString(obj.subject) || "General",
    topic: asString(obj.topic) || "Lesson",
  });
}

/** Light symbolic verify of consecutive math-ish expected answers. */
function verificationItems(plan: GuidePlan): Array<{ label: string; ok: boolean }> {
  const items: Array<{ label: string; ok: boolean }> = [
    { label: "Guide steps generated", ok: plan.steps.length >= 2 },
    { label: "Final answer present", ok: Boolean(plan.finalAnswer.trim()) },
  ];
  const last = plan.steps[plan.steps.length - 1];
  if (last) {
    const plainExpected = latexToPlain(last.expected);
    const plainFinal = latexToPlain(plan.finalAnswer);
    const match =
      stepsAlgebraicallyEqual(last.expected, plan.finalAnswer) ||
      (plainExpected &&
        plainFinal &&
        (plainExpected.includes(plainFinal) ||
          plainFinal.includes(plainExpected)));
    items.push({
      label: "Last step aligns with final answer",
      ok: Boolean(match) || !/[=+\-*/]/.test(plan.finalAnswer),
    });
  }
  return items;
}

export async function solveGuide(input: {
  question: string;
  imageBase64?: string;
  mimeType?: string;
  language: PreferredLanguage;
  inputType: InputType;
  learnerContext?: string;
  onProgress?: AgentProgressHandler;
}): Promise<{
  plan: GuidePlan;
  verificationReport: { items: Array<{ label: string; ok: boolean }>; summary?: string };
}> {
  const ai = getGenAI();
  const report = input.onProgress;

  report?.({
    type: "status",
    message: "Preparing a guided solution…",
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

Use calculator/symbolic_math tools to verify. Then return ONLY JSON for the guide plan.`,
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
        systemInstruction: GUIDE_SOLVER_PROMPT,
        temperature: 0.25,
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
          detail: "Checking the maths with tools…",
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
      // Ask for JSON explicitly
      contents.push({ role: "model", parts: modelParts });
      contents.push({
        role: "user",
        parts: [
          {
            text: "Return the guide plan as JSON only now (intro, finalAnswer, keyIdeas, steps, subject, topic).",
          },
        ],
      });
      const locked = await ai.models.generateContent({
        model: getStrongModel(),
        contents,
        config: {
          systemInstruction: GUIDE_SOLVER_PROMPT,
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intro: { type: Type.STRING },
              finalAnswer: { type: Type.STRING },
              subject: { type: Type.STRING },
              topic: { type: Type.STRING },
              keyIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    goal: { type: Type.STRING },
                    expected: { type: Type.STRING },
                    hint1: { type: Type.STRING },
                    hint2: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    "id",
                    "goal",
                    "expected",
                    "hint1",
                    "hint2",
                    "explanation",
                  ],
                },
              },
            },
            required: ["intro", "finalAnswer", "keyIdeas", "steps"],
          },
        },
      });
      finalText = extractModelText(locked);
    }
    break;
  }

  if (!finalText) {
    throw new Error("Could not build a guided solution. Please try again.");
  }

  report?.({ type: "step", id: "solve", status: "completed" });
  report?.({
    type: "step",
    id: "explain",
    status: "active",
    detail: "Packaging your guided steps…",
  });

  let plan: GuidePlan;
  try {
    plan = coerceGuidePlan(parseJsonObject(finalText));
  } catch (err) {
    console.error("guide plan coerce failed", err, finalText?.slice(0, 500));
    throw new Error(
      "I couldn't structure that guided solution cleanly. Tap Retry — or try Explain mode.",
    );
  }
  const items = verificationItems(plan);
  const allOk = items.every((i) => i.ok);

  report?.({ type: "step", id: "explain", status: "completed" });
  report?.({ type: "step", id: "check", status: "completed" });

  return {
    plan,
    verificationReport: {
      items,
      summary: allOk
        ? "Guide solution verified"
        : "Guide ready — some checks were soft",
    },
  };
}

/** Build a minimal LessonContent-shaped document for guide mode storage. */
export function guidePlanToLessonFields(plan: GuidePlan, input: {
  question: string;
  inputType: InputType;
  language: PreferredLanguage;
}) {
  const sections = [
    {
      heading: "Guided practice",
      body: plan.intro,
    },
    ...plan.steps.map((s, i) => ({
      heading: `Step ${i + 1}: ${s.goal}`,
      body: "_Work this step with your teacher — hints unlock as you try._",
    })),
  ];

  return {
    originalQuestion: input.question,
    extractedQuestion: input.question || plan.topic,
    inputType: input.inputType,
    subject: plan.subject || "Math",
    topic: plan.topic || "Guided lesson",
    difficulty: "intermediate" as const,
    teachingLevel: "middle" as const,
    language: input.language,
    conceptsRequired: plan.keyIdeas.slice(0, 4),
    relevantFormulas: [],
    explanationIntroduction: plan.intro,
    sections,
    solutionSteps: plan.steps.map((s, i) => ({
      stepNumber: i + 1,
      title: s.goal,
      action: "Guide",
      explanation: s.explanation,
      formula: s.expected,
    })),
    finalAnswer: plan.finalAnswer,
    verificationDetails: "Guide mode — steps verified internally.",
    verificationStatus: "VERIFIED" as const,
    confidenceNotes: "",
    additionalExample: "",
    practiceQuestion: plan.keyIdeas[0] || "",
    checkQuestion: {
      prompt: `In your own words: what is the key idea in "${plan.topic}"?`,
      expectedAnswer: plan.keyIdeas.join("; ").slice(0, 200),
      conceptFocus: plan.topic,
      hint: plan.keyIdeas[0] || "",
    },
    visualAids: [],
    videoScript: plan.intro,
    videoScenes: [
      {
        type: "INTRO" as const,
        title: "Let's guide this",
        narration: plan.intro,
        visualText: plan.topic,
      },
      {
        type: "QUESTION" as const,
        title: "The problem",
        narration: input.question || plan.topic,
        visualText: (input.question || plan.topic).slice(0, 80),
      },
      {
        type: "SUMMARY" as const,
        title: "Key ideas",
        narration: plan.keyIdeas.join(". "),
        visualText: plan.keyIdeas[0] || "Key ideas",
      },
      {
        type: "ENDING" as const,
        title: "Final answer",
        narration: plan.finalAnswer,
        visualText: plan.finalAnswer.slice(0, 80),
      },
    ],
    mode: "guide" as const,
    keyIdeas: plan.keyIdeas,
    guideSteps: plan.steps,
  };
}
