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
  const scenes = Array.isArray(obj.scenes)
    ? obj.scenes
    : Array.isArray(obj.slides)
      ? obj.slides
      : [];
  const normalized = scenes.map((scene, i) => {
    const out = normalizeScene(scene);
    if (!out) {
      const preview =
        scene && typeof scene === "object"
          ? JSON.stringify(scene).slice(0, 240)
          : String(scene);
      console.warn(
        `[visual:normalize] dropped scene[${i}] preview=${preview}`,
      );
    }
    return out;
  });
  const cleaned = {
    title: String(obj.title || "Visual lesson"),
    language: obj.language === "ur" ? "ur" : "en",
    answerChecked: obj.answerChecked !== false,
    scenes: normalized.filter((s): s is VisualScene => Boolean(s)),
  };
  console.info(
    `[visual:normalize] rawScenes=${scenes.length} kept=${cleaned.scenes.length}`,
  );
  if (cleaned.scenes.length < 3) {
    throw new Error(
      `Visual lesson needs at least 3 scenes (kept ${cleaned.scenes.length} of ${scenes.length}).`,
    );
  }
  if (cleaned.scenes.length > 18) {
    cleaned.scenes = cleaned.scenes.slice(0, 18);
  }
  return VisualLessonPlanSchema.parse(cleaned);
}

function normalizeScene(raw: unknown): VisualScene | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const narration = String(
    s.narration || s.script || s.voiceover || s.text || "",
  ).trim();
  if (!narration) return null;
  // Models sometimes flatten visual fields onto the scene object.
  const visualRaw =
    s.visual && typeof s.visual === "object"
      ? s.visual
      : {
          type: s.type,
          steps: s.steps,
          nodes: s.nodes,
          edges: s.edges,
          caption: s.caption,
          text: s.keyPoint || s.key_point || s.point,
          emoji: s.emoji,
          question: s.question,
          options: s.options,
          answer: s.answer,
        };
  let visual = normalizeVisual(visualRaw);
  // Salvage unparseable visuals so planning doesn't collapse to <3 scenes.
  if (!visual) {
    visual = {
      type: "key_point",
      text: narration.slice(0, 220),
      emoji: "💡",
    };
  }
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

const ICON_ALIASES: Record<string, DiagramNode["icon"]> = {
  sun: "sun",
  water: "water",
  co2: "co2",
  o2: "o2",
  leaf: "leaf",
  glucose: "glucose",
  cell: "cell",
  arrow: "arrow",
  generic: "generic",
  person: "generic",
  people: "generic",
  money: "generic",
  cash: "generic",
  book: "generic",
  balance: "generic",
  chart: "generic",
  calc: "generic",
  calculator: "generic",
  x: "generic",
  math: "generic",
};

function coerceVisualType(raw: string): string {
  const t = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (
    t === "equation_steps" ||
    t === "equationsteps" ||
    t === "equations" ||
    t === "equation" ||
    t === "steps" ||
    t === "math_steps"
  ) {
    return "equation_steps";
  }
  if (t === "diagram" || t === "graph" || t === "flowchart" || t === "flow") {
    return "diagram";
  }
  if (
    t === "key_point" ||
    t === "keypoint" ||
    t === "key_points" ||
    t === "recap" ||
    t === "summary"
  ) {
    return "key_point";
  }
  if (t === "quiz" || t === "question" || t === "check") {
    return "quiz";
  }
  return t;
}

function normalizeVisual(raw: unknown): SceneVisual | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const type = coerceVisualType(String(v.type || ""));

  if (type === "equation_steps") {
    const steps = Array.isArray(v.steps)
      ? v.steps
          .map((step) => {
            // Models often return steps as plain latex strings.
            if (typeof step === "string") {
              const latex = step.trim();
              return latex ? { latex } : null;
            }
            if (!step || typeof step !== "object") return null;
            const st = step as Record<string, unknown>;
            const latex = String(st.latex || st.expression || st.math || "").trim();
            if (!latex) return null;
            const opRaw =
              st.op && typeof st.op === "object"
                ? (st.op as Record<string, unknown>)
                : null;
            const kindRaw = String(opRaw?.kind || "move")
              .toLowerCase()
              .trim();
            const kindAllow = new Set([
              "subtract",
              "add",
              "divide",
              "multiply",
              "combine",
              "move",
            ]);
            return {
              latex,
              note: st.note ? String(st.note) : undefined,
              op: opRaw
                ? {
                    kind: (kindAllow.has(kindRaw)
                      ? kindRaw
                      : "move") as EquationOp["kind"],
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
            const iconRaw = String(node.icon || "generic")
              .trim()
              .toLowerCase();
            const icon = ICON_ALIASES[iconRaw] || "generic";
            const x = Math.min(100, Math.max(0, Number(node.x ?? 50) || 50));
            const y = Math.min(100, Math.max(0, Number(node.y ?? 50) || 50));
            return {
              id: String(node.id || `n${Math.random().toString(36).slice(2, 7)}`),
              label: String(node.label || node.id || "Node"),
              icon,
              x,
              y,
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
    const text = String(
      v.text || v.content || v.caption || v.message || "",
    ).trim();
    if (!text) return null;
    return {
      type: "key_point",
      text,
      emoji: String(v.emoji || "💡"),
    };
  }

  // Last-resort: salvage unknown visuals as key_point from narration-ish fields.
  if (!type || type === "undefined" || type === "null") {
    const text = String(
      v.text || v.caption || v.content || v.title || "",
    ).trim();
    if (text) {
      return { type: "key_point", text, emoji: "💡" };
    }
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
