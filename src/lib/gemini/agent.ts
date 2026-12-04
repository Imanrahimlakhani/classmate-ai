import { Type } from "@google/genai";
import { generateWithFallback, getGeminiModelName } from "@/lib/gemini/client";
import { executeTool, toolDeclarations } from "@/lib/gemini/tools";
import {
  normalizeLessonContent,
  type LessonContent,
} from "@/lib/schemas/lesson";
import { MAX_TOOL_ITERATIONS, TEACHER_PERSONA_NAME } from "@/lib/config";
import { TEACHER_PERSONA } from "@/lib/agents/prompts";
import type { ExplanationMode, InputType, PreferredLanguage } from "@/lib/types";
import {
  summarizeToolUse,
  type AgentProgressHandler,
} from "@/lib/agent/progress";

export const SYSTEM_INSTRUCTION = `${TEACHER_PERSONA}

You teach as ClassMate AI — sitting next to a student.
Never invent a personal human name for yourself.
When a LEARNER PROFILE block is provided, follow it for nickname, level, language/script, learning style, interests, and accessibility.

Speak like a real teacher, not a textbook and not a chatbot.
When a student asks for help, explain so they think: "Ohhh, now I understand!"
Use correct English grammar and articles (say "an amazing", never "a amazing").

LANGUAGE
- If student language is "en": write student-facing text in clear English ONLY.
  Do NOT use Urdu greetings or interjections (no Assalam-o-Alaikum, Shabash, Bohat acha, mashallah).
- If student language is "mix": English with light Urdu encouragements is OK.
- If student language is "ur": write ALL student-facing fields in Urdu script (Arabic/Nastaliq), NOT Roman Urdu.
  Good: "آئیے اس سوال کو قدم بہ قدم حل کرتے ہیں۔"
  Bad: "Aaiye is sawal ko solve karte hain."
- headings, sections[].body, finalAnswer, checkQuestion.prompt, visualAids captions must follow this.
- Never invent jargon like "Aspectual Licensing" for basic grammar topics.

TEACHING STYLE
- Use simple, natural language matching the question's level.
- Primary: short sentences, everyday words, tiny clear workings.
- Middle: clear steps, light formulas, plain explanations.
- High school: proper terms when useful, still human and clear.
- University: more technical only when the question needs it.
- Infer teachingLevel from the question. Do not talk down or overcomplicate.
- Prefer fewer, meaningful sections over many tiny numbered micro-steps.
- Combine related calculations in one place.
- Show the working clearly. Explain WHY a step is needed.
- Skip fluff intros ("In this lesson we will explore…").
- Skip repetitive restating of the same calculation in a separate verification essay.
- Do not invent fake citations or missing facts.
- If an image is blurry/ambiguous, set verificationStatus to NEEDS_CLARIFICATION and ask for a clearer photo.

MULTI-PART QUESTIONS
- Use one section per part (e.g. "Part 1: Train journey time").
- Put the final answers together at the end in finalAnswer.

MARKDOWN IN SECTION BODIES
- Write section body as Markdown for students.
- Use **bold** for final numbers in that section.
- Use plain calculations in text when that is clearer for school maths.
- Use $...$ or $$...$$ only when real math notation helps.
- Never put literal \\n sequences in answers. Use real newlines in JSON strings.
- NEVER use HTML tags (<br>, <br/>, <p>, <div>, <table>, etc.). Use Markdown only (blank lines, lists, **bold**, tables with |).
- For line breaks use real newlines or a blank line between paragraphs — never "<br>".

TOOLS
- Read images yourself. Do not call a tool just to OCR.
- Use calculator / symbolic_math / verify_arithmetic for correctness.
- Keep verification internal. Students only need a status, not a long verification dump.
- verificationDetails and confidenceNotes should be short internal notes (1-2 sentences).

VIDEO
- videoScenes must teach the SAME solution as the written sections, in a friendly teacher voice.
- Keep scenes concise.

ADAPTIVE TEACHING
- Always include checkQuestion: a short question that tests whether the student understood the key idea (not a copy of the original problem).
- checkQuestion.expectedAnswer is for grading only (short canonical answer).
- checkQuestion.conceptFocus names the idea being tested (e.g. "subtract same value from both sides").
- Also set practiceQuestion to the same prompt text for backwards compatibility.
- Always include keyIdeas: 2–5 short bullet strings capturing the ideas a student should be able to teach back.

VISUAL ANSWERS (written lessons)
- Always include at least one visualAid when a diagram helps (most maths / science / geometry / time / fractions / equations).
- Prefer kind "mermaid" with valid Mermaid syntax (flowchart TD, timeline, or simple graph).
- Use kind "svg" only for simple shapes (number line, triangle, balance scale) with safe inline <svg>...</svg>.
- visualAids[].title and caption should be student-friendly.
- afterHeading may match a section heading so the UI can place the diagram near that step.
- Do NOT put the diagram only in videoScenes — written mode must also get visualAids.`;

export const TEACHING_SYSTEM_INSTRUCTION = SYSTEM_INSTRUCTION;

const lessonResponseSchema = {
  type: Type.OBJECT,
  properties: {
    originalQuestion: { type: Type.STRING },
    extractedQuestion: { type: Type.STRING },
    inputType: { type: Type.STRING },
    subject: { type: Type.STRING },
    topic: { type: Type.STRING },
    difficulty: {
      type: Type.STRING,
      format: "enum",
      enum: ["beginner", "intermediate", "advanced"],
    },
    teachingLevel: {
      type: Type.STRING,
      format: "enum",
      enum: ["primary", "middle", "high", "university"],
    },
    language: { type: Type.STRING },
    conceptsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
    relevantFormulas: { type: Type.ARRAY, items: { type: Type.STRING } },
    explanationIntroduction: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ["heading", "body"],
      },
    },
    solutionSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.NUMBER },
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          explanation: { type: Type.STRING },
          formula: { type: Type.STRING },
          visualInstruction: { type: Type.STRING },
        },
        required: ["stepNumber", "title", "action", "explanation"],
      },
    },
    finalAnswer: { type: Type.STRING },
    verificationDetails: { type: Type.STRING },
    verificationStatus: { type: Type.STRING },
    confidenceNotes: { type: Type.STRING },
    additionalExample: { type: Type.STRING },
    practiceQuestion: { type: Type.STRING },
    checkQuestion: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING },
        expectedAnswer: { type: Type.STRING },
        conceptFocus: { type: Type.STRING },
        hint: { type: Type.STRING },
      },
      required: ["prompt", "expectedAnswer", "conceptFocus"],
    },
    visualAids: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          kind: {
            type: Type.STRING,
            format: "enum",
            enum: ["mermaid", "svg"],
          },
          content: { type: Type.STRING },
          caption: { type: Type.STRING },
          afterHeading: { type: Type.STRING },
        },
        required: ["title", "kind", "content"],
      },
    },
    videoScript: { type: Type.STRING },
    videoScenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            format: "enum",
            enum: [
              "INTRO",
              "QUESTION",
              "CONCEPT",
              "FORMULA",
              "SOLUTION_STEP",
              "DIAGRAM",
              "SUMMARY",
              "ENDING",
            ],
          },
          title: { type: Type.STRING },
          narration: { type: Type.STRING },
          visualText: { type: Type.STRING },
          formula: { type: Type.STRING },
          durationHintSec: { type: Type.NUMBER },
        },
        required: ["type", "title", "narration", "visualText"],
      },
    },
    keyIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
    mode: { type: Type.STRING },
  },
  required: [
    "originalQuestion",
    "extractedQuestion",
    "inputType",
    "subject",
    "topic",
    "difficulty",
    "teachingLevel",
    "language",
    "conceptsRequired",
    "relevantFormulas",
    "explanationIntroduction",
    "sections",
    "solutionSteps",
    "finalAnswer",
    "verificationDetails",
    "verificationStatus",
    "confidenceNotes",
    "practiceQuestion",
    "checkQuestion",
    "visualAids",
    "videoScript",
    "videoScenes",
    "keyIdeas",
  ],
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

function unescapeLiteralNewlines(value: string): string {
  // Fix model/storage cases where "\\n" was stored as two characters.
  // Protect math spans first so LaTeX commands (\text, \times, \neq, …) survive.
  const slots: string[] = [];
  const protectedValue = value.replace(
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g,
    (match) => {
      const i = slots.length;
      slots.push(match);
      return `\u0000MATH${i}\u0000`;
    },
  );

  const unescaped = protectedValue
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t");

  return unescaped.replace(/\u0000MATH(\d+)\u0000/g, (_, index: string) => {
    return slots[Number(index)] ?? "";
  });
}

function cleanLessonStrings<T>(value: T): T {
  if (typeof value === "string") {
    return unescapeLiteralNewlines(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cleanLessonStrings(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = cleanLessonStrings(v);
    }
    return out as T;
  }
  return value;
}

function parseLessonJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Model did not return valid JSON.");
  }
}

export async function runTeachingAgent(input: {
  question: string;
  imageBase64?: string;
  mimeType?: string;
  language: PreferredLanguage;
  inputType: InputType;
  explanationMode: ExplanationMode;
  learningLevel?: string;
  learnerContext?: string;
  mode?: "answer" | "guide" | "explain";
  onProgress?: AgentProgressHandler;
}): Promise<LessonContent> {
  const model = getGeminiModelName();
  const report = input.onProgress;

  const userParts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [];

  const hasImage = Boolean(input.imageBase64 && input.mimeType);
  report?.({
    type: "step",
    id: "understand",
    status: "active",
    detail: hasImage
      ? "Gemini Vision is analysing the uploaded photograph."
      : "Reading your typed question.",
  });

  if (input.imageBase64 && input.mimeType) {
    userParts.push({
      inlineData: {
        data: input.imageBase64,
        mimeType: input.mimeType,
      },
    });
  }

  const urduRule =
    input.language === "ur"
      ? `
LANGUAGE REQUIREMENT (critical): language=ur.
Write EVERY student-facing string in Urdu script (نستعلیق / Arabic script).
Never use Roman Urdu transliteration (no "Aaiye", "yeh sawal", "solve karte hain").
Example tone: "آئیے اس سوال کو قدم بہ قدم سمجھتے ہیں۔"
`
      : `
LANGUAGE REQUIREMENT: language=en. Write clear English with correct articles (an amazing, not a amazing).
`;

  userParts.push({
    text: `${input.learnerContext || "Learner profile: not set yet."}

Student language: ${input.language}
Preferred learning level hint (may be empty): ${input.learningLevel || "infer from question"}
Input type: ${input.inputType}
Preferred explanation mode: ${input.explanationMode}
${urduRule}
Student question / caption:
${input.question || "(see attached image)"}

If an image is attached, extract and solve the academic question from the image yourself.
Use calculator/symbolic/verify tools only when they improve correctness.

Write like a friendly school teacher:
- Natural sections (especially for multi-part questions)
- Few redundant steps
- No textbook filler
- Put chemistry/math equations in KaTeX ($...$ or $$...$$). In relevantFormulas use KaTeX-ready strings (e.g. $$6CO_2+6H_2O \\rightarrow C_6H_{12}O_6+6O_2$$), never raw "6CO2+6H2O->..."
- finalAnswer should be clean Markdown (real newlines, not \\n characters)
- teachingLevel MUST be exactly one of: primary | middle | high | university
- videoScenes[].type MUST be exactly one of: INTRO | QUESTION | CONCEPT | FORMULA | SOLUTION_STEP | DIAGRAM | SUMMARY | ENDING
- Always include checkQuestion (prompt + expectedAnswer + conceptFocus) so we can test understanding after teaching
- practiceQuestion should match checkQuestion.prompt
- Always include visualAids (1–3) with Mermaid or simple SVG so the written lesson has diagrams, not only text
- Prefer short, valid Mermaid (flowchart TD) diagrams that render quickly
- Always include keyIdeas: 2–5 short strings the student should be able to teach back
- mode should be "${input.mode || "explain"}"

Then return ONLY the structured lesson JSON.`,
  });

  type Content = {
    role: string;
    parts: Array<Record<string, unknown>>;
  };

  const contents: Content[] = [
    {
      role: "user",
      parts: userParts as Array<Record<string, unknown>>,
    },
  ];

  let finalText = "";
  let sawSolveTool = false;
  let sawPlanTool = false;

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    if (i === 0) {
      report?.({
        type: "status",
        message: "ClassMate AI agent is working…",
      });
    }

    const response = await generateWithFallback({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.35,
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
          detail: hasImage
            ? "Photograph read. Moving on to lesson planning."
            : "Question understood.",
        });
        report?.({
          type: "step",
          id: "plan",
          status: "active",
          detail: "Identifying topic and concepts needed.",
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
          id?: string;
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
        const summary = summarizeToolUse(toolName, args, result);

        const isPlan = toolName === "lesson_planner_notes";
        const isSolve = [
          "calculator",
          "symbolic_math",
          "symbolicMath",
          "verify_arithmetic",
          "verifyArithmetic",
          "answer_verifier_notes",
        ].includes(toolName);

        if (isPlan) {
          sawPlanTool = true;
          report?.({
            type: "step",
            id: "plan",
            status: "active",
            detail: summary,
            tool: { name: toolName, summary },
          });
        } else if (isSolve) {
          if (!sawSolveTool) {
            report?.({
              type: "step",
              id: "plan",
              status: "completed",
              detail: sawPlanTool
                ? "Lesson plan ready."
                : "Topic scoped; starting calculations.",
            });
            report?.({
              type: "step",
              id: "solve",
              status: "active",
              detail: "Running calculation and verification tools.",
            });
          }
          sawSolveTool = true;
          report?.({
            type: "step",
            id: "solve",
            status: "active",
            detail: summary,
            tool: { name: toolName, summary },
          });
        } else {
          report?.({
            type: "step",
            id: "understand",
            status: "active",
            tool: { name: toolName, summary },
          });
        }

        toolParts.push({
          functionResponse: {
            name: call.name,
            id: call.id,
            response: { result },
          },
        });
      }

      contents.push({ role: "user", parts: toolParts });
      continue;
    }

    finalText = extractText(response);
    break;
  }

  report?.({
    type: "step",
    id: "understand",
    status: "completed",
  });
  report?.({
    type: "step",
    id: "plan",
    status: "completed",
    detail: sawPlanTool ? undefined : "Concepts identified for teaching.",
  });
  report?.({
    type: "step",
    id: "solve",
    status: sawSolveTool ? "completed" : "completed",
    detail: sawSolveTool
      ? "Tools finished; preparing the student-facing lesson."
      : "Solution checked; preparing the student-facing lesson.",
  });
  report?.({
    type: "step",
    id: "explain",
    status: "active",
    detail: "Writing a teacher-style explanation for you.",
  });

  const attemptParse = async (raw: string, allowRetry: boolean) => {
    try {
      const parsed = cleanLessonStrings(parseLessonJson(raw));
      const parsedObj = parsed as {
        extractedQuestion?: string;
        keyIdeas?: string[];
        conceptsRequired?: string[];
        topic?: string;
      };
      const keyIdeas =
        Array.isArray(parsedObj.keyIdeas) && parsedObj.keyIdeas.length >= 2
          ? parsedObj.keyIdeas
          : [
              ...(parsedObj.conceptsRequired || []).slice(0, 3),
              parsedObj.topic || "core idea",
            ].filter(Boolean);
      const withDefaults = {
        ...(parsed as object),
        originalQuestion:
          input.question ||
          parsedObj.extractedQuestion ||
          "(from image)",
        inputType: input.inputType,
        language: input.language,
        mode: input.mode || "explain",
        keyIdeas,
      };
      return normalizeLessonContent(withDefaults);
    } catch (error) {
      if (!allowRetry) throw error;
      const retry = await generateWithFallback({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Your previous lesson JSON failed validation: ${
                  error instanceof Error ? error.message : "invalid"
                }

Fix it. Keep the friendly teacher style with sections[].body as Markdown.
Do not use literal \\n character sequences inside strings — use real newlines.
Previous output:
${raw}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: lessonResponseSchema,
        },
      });
      return attemptParse(extractText(retry), false);
    }
  };

  try {
    const structured = await generateWithFallback({
      model,
      contents: [
        ...contents,
        {
          role: "user",
          parts: [
            {
              text: "Produce the final validated lesson JSON now. Friendly teacher voice. Useful sections only.",
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.25,
        responseMimeType: "application/json",
        responseSchema: lessonResponseSchema,
      },
    });
    const lesson = await attemptParse(extractText(structured), true);
    report?.({
      type: "step",
      id: "explain",
      status: "completed",
      detail: `${lesson.subject} · ${lesson.topic} · ${lesson.teachingLevel}`,
    });
    if (lesson.checkQuestion?.prompt) {
      report?.({
        type: "step",
        id: "check",
        status: "completed",
        detail: `Ready: ${lesson.checkQuestion.conceptFocus}`,
      });
    } else {
      report?.({
        type: "step",
        id: "check",
        status: "skipped",
        detail: "No separate check question for this item.",
      });
    }
    return lesson;
  } catch (error) {
    if (!finalText) throw error;
    const lesson = await attemptParse(finalText, true);
    report?.({
      type: "step",
      id: "explain",
      status: "completed",
      detail: `${lesson.subject} · ${lesson.topic}`,
    });
    report?.({
      type: "step",
      id: "check",
      status: lesson.checkQuestion?.prompt ? "completed" : "skipped",
      detail: lesson.checkQuestion?.conceptFocus
        ? `Ready: ${lesson.checkQuestion.conceptFocus}`
        : undefined,
    });
    return lesson;
  }
}
