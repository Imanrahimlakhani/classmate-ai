import { Type } from "@google/genai";
import { friendlyAiError, generateWithFallback, getStrongModel } from "@/lib/agents/models";
import { REEXPLAIN_PROMPT } from "@/lib/agents/prompts";
import type { LearnerLearning, LearnerProfile } from "@/lib/learner/types";
import type { ReexplainStyle } from "@/lib/agents/schemas";
import { extractModelText, parseJsonObject } from "@/lib/agents/json";

const STYLE_ORDER: ReexplainStyle[] = [
  "diagram",
  "story",
  "smaller_steps",
  "simpler_words",
  "visual_lesson",
];

export function pickNextReexplainStyle(input: {
  profile?: LearnerProfile | null;
  learning?: LearnerLearning | null;
  topic: string;
  previousStyle?: string | null;
}): ReexplainStyle {
  const preferred = (input.profile?.learningStyles || []).map((id) => {
    if (id === "pictures") return "diagram";
    if (id === "stories") return "story";
    if (id === "quick") return "simpler_words";
    if (id === "steps") return "smaller_steps";
    return id;
  }) as ReexplainStyle[];

  const tried = new Set([
    ...(input.learning?.stylesTriedPerTopic?.[input.topic] || []),
    ...(input.previousStyle ? [input.previousStyle] : []),
  ]);

  const candidates = [
    ...preferred.filter((s) => STYLE_ORDER.includes(s as ReexplainStyle)),
    ...STYLE_ORDER,
  ] as ReexplainStyle[];

  for (const style of candidates) {
    if (!tried.has(style)) return style;
  }
  return STYLE_ORDER[(tried.size + 1) % STYLE_ORDER.length]!;
}

export async function reexplainLesson(input: {
  style: ReexplainStyle;
  lessonSummary: string;
  finalAnswer: string;
  learnerContext?: string;
  topic: string;
}): Promise<{ style: ReexplainStyle; content: string; opener: string }> {
  if (input.style === "visual_lesson") {
    return {
      style: input.style,
      opener: "No problem — let's watch it as a short visual lesson.",
      content:
        "Open the Visual lesson below for an animated, narrated walkthrough.",
    };
  }

  try {
    const response = await generateWithFallback({
      model: getStrongModel(),
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${input.learnerContext || ""}

Topic: ${input.topic}
Style: ${input.style}
Verified final answer: ${input.finalAnswer}
Current explanation summary:
${input.lessonSummary.slice(0, 5000)}

Return JSON { opener, content } where content is Markdown for the student.`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: REEXPLAIN_PROMPT,
        temperature: 0.45,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            opener: { type: Type.STRING },
            content: { type: Type.STRING },
          },
          required: ["opener", "content"],
        },
      },
    });

    const raw = parseJsonObject(extractModelText(response)) as {
      opener?: string;
      content?: string;
    };
    return {
      style: input.style,
      opener:
        raw.opener ||
        "No problem, let's try it a different way.",
      content: raw.content || input.lessonSummary,
    };
  } catch (err) {
    throw new Error(friendlyAiError(err));
  }
}