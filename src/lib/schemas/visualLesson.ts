import { z } from "zod";

export const EquationOpSchema = z.object({
  kind: z.enum([
    "subtract",
    "add",
    "divide",
    "multiply",
    "combine",
    "move",
  ]),
  term: z.string(),
  highlight: z.array(z.string()).default([]),
});

export const EquationStepSchema = z.object({
  latex: z.string().min(1),
  op: EquationOpSchema.optional(),
  note: z.string().optional(),
});

export const DiagramNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  icon: z.enum([
    "sun",
    "water",
    "co2",
    "o2",
    "leaf",
    "glucose",
    "cell",
    "arrow",
    "generic",
  ]),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  color: z.string().optional(),
});

export const DiagramEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string().optional(),
});

export const EquationStepsVisualSchema = z.object({
  type: z.literal("equation_steps"),
  steps: z.array(EquationStepSchema).min(1),
});

export const DiagramVisualSchema = z.object({
  type: z.literal("diagram"),
  nodes: z.array(DiagramNodeSchema).min(1),
  edges: z.array(DiagramEdgeSchema).default([]),
  caption: z.string().optional(),
});

export const KeyPointVisualSchema = z.object({
  type: z.literal("key_point"),
  text: z.string().min(1),
  emoji: z.string().default("💡"),
});

export const QuizVisualSchema = z.object({
  type: z.literal("quiz"),
  question: z.string().min(1),
  options: z.array(z.string()).min(2),
  answer: z.string().min(1),
});

export const SceneVisualSchema = z.discriminatedUnion("type", [
  EquationStepsVisualSchema,
  DiagramVisualSchema,
  KeyPointVisualSchema,
  QuizVisualSchema,
]);

export const VisualSceneSchema = z.object({
  narration: z.string().min(1),
  visual: SceneVisualSchema,
  audioUrl: z.string().optional(),
  audioStoragePath: z.string().optional(),
  durationSec: z.number().positive().optional(),
});

export const VisualLessonPlanSchema = z.object({
  title: z.string().min(1),
  /**
   * New plans aim for 10–16 scenes (see planAgent).
   * Min stays 3 so older saved visuals still load.
   */
  scenes: z.array(VisualSceneSchema).min(3).max(18),
  answerChecked: z.boolean().default(true),
  language: z.enum(["en", "ur"]).default("en"),
});

export type EquationOp = z.infer<typeof EquationOpSchema>;
export type EquationStep = z.infer<typeof EquationStepSchema>;
export type DiagramNode = z.infer<typeof DiagramNodeSchema>;
export type SceneVisual = z.infer<typeof SceneVisualSchema>;
export type VisualScene = z.infer<typeof VisualSceneSchema>;
export type VisualLessonPlan = z.infer<typeof VisualLessonPlanSchema>;

export function parseVisualScene(raw: unknown): VisualScene | null {
  return normalizeScene(raw);
}

export function normalizeVisualPlan(raw: unknown): VisualLessonPlan {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const scenes = Array.isArray(obj.scenes) ? obj.scenes : [];
  const cleaned = {
    title: String(obj.title || "Visual lesson"),
    language: obj.language === "ur" ? "ur" : "en",
    answerChecked: obj.answerChecked !== false,
    scenes: scenes
      .map((scene) => normalizeScene(scene))
      .filter((s): s is VisualScene => Boolean(s)),
  };
  if (cleaned.scenes.length < 3) {
    throw new Error("Visual lesson needs at least 3 scenes.");
  }
  if (cleaned.scenes.length > 18) {
    cleaned.scenes = cleaned.scenes.slice(0, 18);
  }
  return VisualLessonPlanSchema.parse(cleaned);
}

function normalizeScene(raw: unknown): VisualScene | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const narration = String(s.narration || "").trim();
  if (!narration) return null;
  const visual = normalizeVisual(s.visual);
  if (!visual) return null;
  return {
    narration,
    visual,
    audioUrl: typeof s.audioUrl === "string" ? s.audioUrl : undefined,
    audioStoragePath:
      typeof s.audioStoragePath === "string" ? s.audioStoragePath : undefined,
    durationSec:
      typeof s.durationSec === "number" && s.durationSec > 0
        ? s.durationSec
        : undefined,
  };
}

function normalizeVisual(raw: unknown): SceneVisual | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const type = String(v.type || "");

  if (type === "equation_steps") {
    const steps = Array.isArray(v.steps)
      ? v.steps
          .map((step) => {
            if (!step || typeof step !== "object") return null;
            const st = step as Record<string, unknown>;
            const latex = String(st.latex || "").trim();
            if (!latex) return null;
            const opRaw =
              st.op && typeof st.op === "object"
                ? (st.op as Record<string, unknown>)
                : null;
            return {
              latex,
              note: st.note ? String(st.note) : undefined,
              op: opRaw
                ? {
                    kind: String(opRaw.kind || "move") as EquationOp["kind"],
                    term: String(opRaw.term || ""),
                    highlight: Array.isArray(opRaw.highlight)
                      ? opRaw.highlight.map(String)
                      : [String(opRaw.term || "")].filter(Boolean),
                  }
                : undefined,
            };
          })
          .filter(Boolean)
      : [];
    if (!steps.length) return null;
    return { type: "equation_steps", steps: steps as EquationStep[] };
  }

  if (type === "diagram") {
    const nodes = Array.isArray(v.nodes)
      ? v.nodes
          .map((n) => {
            if (!n || typeof n !== "object") return null;
            const node = n as Record<string, unknown>;
            return {
              id: String(node.id || ""),
              label: String(node.label || ""),
              icon: String(node.icon || "generic") as DiagramNode["icon"],
              x: Number(node.x ?? 50),
              y: Number(node.y ?? 50),
              color: node.color ? String(node.color) : undefined,
            };
          })
          .filter((n) => n && n.id && n.label)
      : [];
    if (!nodes.length) return null;
    const edges = Array.isArray(v.edges)
      ? v.edges
          .map((e) => {
            if (!e || typeof e !== "object") return null;
            const edge = e as Record<string, unknown>;
            return {
              from: String(edge.from || ""),
              to: String(edge.to || ""),
              label: edge.label ? String(edge.label) : undefined,
            };
          })
          .filter((e) => e && e.from && e.to)
      : [];
    return {
      type: "diagram",
      nodes: nodes as DiagramNode[],
      edges: edges as Array<{ from: string; to: string; label?: string }>,
      caption: v.caption ? String(v.caption) : undefined,
    };
  }

  if (type === "key_point") {
    const text = String(v.text || "").trim();
    if (!text) return null;
    return {
      type: "key_point",
      text,
      emoji: String(v.emoji || "💡"),
    };
  }

  if (type === "quiz") {
    const question = String(v.question || "").trim();
    const options = Array.isArray(v.options)
      ? v.options.map(String).filter(Boolean)
      : [];
    const answer = String(v.answer || "").trim();
    if (!question || options.length < 2 || !answer) return null;
    return { type: "quiz", question, options, answer };
  }

  return null;
}
