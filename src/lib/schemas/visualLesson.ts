import { z } from "zod";

/** Short on-screen labels — never dump full narration onto the canvas. */
const shortText = z.string().max(80);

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

export const BeatSchema = z.object({
  atSec: z.number().min(0).default(0),
  focus: z.string().optional(),
});

export const IconIdSchema = z.enum([
  "sun",
  "water",
  "co2",
  "o2",
  "leaf",
  "glucose",
  "cell",
  "chloroplast",
  "arrow",
  "coin",
  "ledger",
  "scale",
  "car",
  "generic",
]);

export const EquationStepsVisualSchema = z.object({
  type: z.literal("equationSteps"),
  steps: z.array(EquationStepSchema).min(1),
});

export const BalanceScaleVisualSchema = z.object({
  type: z.literal("balanceScale"),
  left: z.array(z.string()).min(1),
  right: z.array(z.string()).min(1),
  tilt: z.array(z.number()).default([]), // -1 left heavy … 1 right heavy per beat
});

export const JournalRowSchema = z.object({
  date: z.string().default(""),
  particulars: z.string().min(1),
  lf: z.string().default(""),
  debit: z.string().default(""),
  credit: z.string().default(""),
});

export const JournalEntryVisualSchema = z.object({
  type: z.literal("journalEntry"),
  heading: z.string().optional(),
  rows: z.array(JournalRowSchema).min(1),
});

export const TAccountVisualSchema = z.object({
  type: z.literal("tAccount"),
  title: z.string().min(1),
  debits: z.array(z.object({ label: z.string(), amount: z.string() })),
  credits: z.array(z.object({ label: z.string(), amount: z.string() })),
});

export const CalcRowSchema = z.object({
  label: z.string().min(1),
  amount: z.string().min(1),
  emphasize: z.boolean().optional(),
});

export const CalcTableVisualSchema = z.object({
  type: z.literal("calcTable"),
  heading: z.string().optional(),
  rows: z.array(CalcRowSchema).min(1),
});

export const SplitBarVisualSchema = z.object({
  type: z.literal("splitBar"),
  ratio: z.string().default("3:2"),
  parts: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      color: z.string().optional(),
    }),
  ).min(2),
});

export const PieSplitVisualSchema = z.object({
  type: z.literal("pieSplit"),
  parts: z.array(
    z.object({
      label: z.string(),
      value: z.number(),
      display: z.string(),
      color: z.string().optional(),
    }),
  ).min(2),
});

export const ProcessNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  icon: IconIdSchema.default("generic"),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

export const ProcessFlowVisualSchema = z.object({
  type: z.literal("processFlow"),
  nodes: z.array(ProcessNodeSchema).min(1),
  edges: z
    .array(
      z.object({
        from: z.string(),
        to: z.string(),
        label: z.string().optional(),
      }),
    )
    .default([]),
});

export const LabeledDiagramVisualSchema = z.object({
  type: z.literal("labeledDiagram"),
  illustration: IconIdSchema.default("leaf"),
  labels: z.array(
    z.object({
      text: z.string(),
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    }),
  ),
});

export const GraphVisualSchema = z.object({
  type: z.literal("graph"),
  xLabel: z.string().default("x"),
  yLabel: z.string().default("y"),
  points: z.array(z.object({ x: z.number(), y: z.number() })).min(2),
});

export const KeyIdeaVisualSchema = z.object({
  type: z.literal("keyIdea"),
  text: z.string().min(1).max(120),
  emoji: z.string().default("💡"),
});

export const MistakeAlertVisualSchema = z.object({
  type: z.literal("mistakeAlert"),
  wrong: z.string().min(1),
  right: z.string().min(1),
});

export const QuizVisualSchema = z.object({
  type: z.literal("quiz"),
  question: z.string().min(1),
  options: z.array(z.string()).min(2),
  answer: z.string().min(1),
});

/** Legacy aliases kept for older saved plans */
export const LegacyDiagramVisualSchema = z.object({
  type: z.literal("diagram"),
  nodes: z.array(ProcessNodeSchema).min(1),
  edges: z
    .array(
      z.object({
        from: z.string(),
        to: z.string(),
        label: z.string().optional(),
      }),
    )
    .default([]),
  caption: z.string().optional(),
});

export const LegacyEquationVisualSchema = z.object({
  type: z.literal("equation_steps"),
  steps: z.array(EquationStepSchema).min(1),
});

export const LegacyKeyPointVisualSchema = z.object({
  type: z.literal("key_point"),
  text: z.string().min(1),
  emoji: z.string().default("💡"),
});

export const SceneVisualSchema = z.discriminatedUnion("type", [
  EquationStepsVisualSchema,
  BalanceScaleVisualSchema,
  JournalEntryVisualSchema,
  TAccountVisualSchema,
  CalcTableVisualSchema,
  SplitBarVisualSchema,
  PieSplitVisualSchema,
  ProcessFlowVisualSchema,
  LabeledDiagramVisualSchema,
  GraphVisualSchema,
  KeyIdeaVisualSchema,
  MistakeAlertVisualSchema,
  QuizVisualSchema,
  LegacyDiagramVisualSchema,
  LegacyEquationVisualSchema,
  LegacyKeyPointVisualSchema,
]);

export const VisualSceneSchema = z.object({
  narration: z.string().min(1),
  /** Short slide title — max ~6 words */
  title: shortText.optional(),
  /** On-canvas headline — never the full narration */
  onScreen: shortText.optional(),
  beats: z.array(BeatSchema).default([]),
  visual: SceneVisualSchema,
  audioUrl: z.string().optional(),
  audioStoragePath: z.string().optional(),
  durationSec: z.number().positive().optional(),
});

export const VisualLessonPlanSchema = z.object({
  title: z.string().min(1),
  scenes: z.array(VisualSceneSchema).min(3).max(18),
  answerChecked: z.boolean().default(true),
  language: z.enum(["en", "ur"]).default("en"),
  subjectHint: z.string().optional(),
});

export type EquationOp = z.infer<typeof EquationOpSchema>;
export type EquationStep = z.infer<typeof EquationStepSchema>;
export type SceneVisual = z.infer<typeof SceneVisualSchema>;
export type VisualScene = z.infer<typeof VisualSceneSchema>;
export type VisualLessonPlan = z.infer<typeof VisualLessonPlanSchema>;
export type IconId = z.infer<typeof IconIdSchema>;

export function parseVisualScene(raw: unknown): VisualScene | null {
  return normalizeScene(raw);
}

const ICON_ALIASES: Record<string, IconId> = {
  sun: "sun",
  water: "water",
  co2: "co2",
  o2: "o2",
  leaf: "leaf",
  glucose: "glucose",
  cell: "cell",
  chloroplast: "chloroplast",
  arrow: "arrow",
  coin: "coin",
  money: "coin",
  cash: "coin",
  ledger: "ledger",
  book: "ledger",
  scale: "scale",
  balance: "scale",
  car: "car",
  generic: "generic",
  person: "generic",
  people: "generic",
};

function coerceType(raw: string): string {
  const t = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const map: Record<string, string> = {
    equation_steps: "equationSteps",
    equationsteps: "equationSteps",
    equations: "equationSteps",
    equation: "equationSteps",
    steps: "equationSteps",
    balance_scale: "balanceScale",
    balancescale: "balanceScale",
    scale: "balanceScale",
    journal_entry: "journalEntry",
    journalentry: "journalEntry",
    journal: "journalEntry",
    t_account: "tAccount",
    taccount: "tAccount",
    calc_table: "calcTable",
    calctable: "calcTable",
    table: "calcTable",
    split_bar: "splitBar",
    splitbar: "splitBar",
    pie_split: "pieSplit",
    piesplit: "pieSplit",
    process_flow: "processFlow",
    processflow: "processFlow",
    flowchart: "processFlow",
    diagram: "processFlow",
    labeled_diagram: "labeledDiagram",
    labeleddiagram: "labeledDiagram",
    graph: "graph",
    key_point: "keyIdea",
    keypoint: "keyIdea",
    key_idea: "keyIdea",
    keyidea: "keyIdea",
    mistake_alert: "mistakeAlert",
    mistakealert: "mistakeAlert",
    quiz: "quiz",
  };
  return map[t] || raw;
}

function clipWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}…`;
}

function normalizeVisual(raw: unknown): SceneVisual | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  const type = coerceType(String(v.type || ""));

  if (type === "equationSteps" || type === "equation_steps") {
    const steps = Array.isArray(v.steps)
      ? v.steps
          .map((step) => {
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
            const kindRaw = String(opRaw?.kind || "move").toLowerCase();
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
    return { type: "equationSteps", steps: steps as EquationStep[] };
  }

  if (type === "balanceScale") {
    const left = Array.isArray(v.left)
      ? v.left.map(String)
      : [String(v.leftExpr || "LHS")];
    const right = Array.isArray(v.right)
      ? v.right.map(String)
      : [String(v.rightExpr || "RHS")];
    return {
      type: "balanceScale",
      left,
      right,
      tilt: Array.isArray(v.tilt) ? v.tilt.map(Number) : [],
    };
  }

  if (type === "journalEntry") {
    const rows = Array.isArray(v.rows)
      ? v.rows
          .map((r) => {
            if (!r || typeof r !== "object") return null;
            const row = r as Record<string, unknown>;
            return {
              date: String(row.date || ""),
              particulars: String(row.particulars || row.account || ""),
              lf: String(row.lf || row.LF || ""),
              debit: String(row.debit || row.dr || ""),
              credit: String(row.credit || row.cr || ""),
            };
          })
          .filter((r) => r && r.particulars)
      : [];
    if (!rows.length) return null;
    return {
      type: "journalEntry",
      heading: v.heading ? String(v.heading) : undefined,
      rows: rows as z.infer<typeof JournalRowSchema>[],
    };
  }

  if (type === "tAccount") {
    const mapSide = (side: unknown) =>
      Array.isArray(side)
        ? side
            .map((item) => {
              if (typeof item === "string") return { label: item, amount: "" };
              if (!item || typeof item !== "object") return null;
              const o = item as Record<string, unknown>;
              return {
                label: String(o.label || o.account || ""),
                amount: String(o.amount || o.value || ""),
              };
            })
            .filter((x): x is { label: string; amount: string } =>
              Boolean(x && x.label),
            )
        : [];
    return {
      type: "tAccount",
      title: String(v.title || v.account || "Account"),
      debits: mapSide(v.debits || v.dr),
      credits: mapSide(v.credits || v.cr),
    };
  }

  if (type === "calcTable") {
    const rows = Array.isArray(v.rows)
      ? v.rows
          .map((r) => {
            if (!r || typeof r !== "object") return null;
            const row = r as Record<string, unknown>;
            return {
              label: String(row.label || ""),
              amount: String(row.amount || row.value || ""),
              emphasize: Boolean(row.emphasize),
            };
          })
          .filter((r) => r && r.label && r.amount)
      : [];
    if (!rows.length) return null;
    return {
      type: "calcTable",
      heading: v.heading ? String(v.heading) : undefined,
      rows: rows as z.infer<typeof CalcRowSchema>[],
    };
  }

  if (type === "splitBar") {
    const parts = Array.isArray(v.parts)
      ? v.parts
          .map((p) => {
            if (!p || typeof p !== "object") return null;
            const o = p as Record<string, unknown>;
            return {
              label: String(o.label || ""),
              value: String(o.value || o.amount || ""),
              color: o.color ? String(o.color) : undefined,
            };
          })
          .filter((p) => p && p.label)
      : [];
    if (parts.length < 2) return null;
    return {
      type: "splitBar",
      ratio: String(v.ratio || "3:2"),
      parts: parts as Array<{ label: string; value: string; color?: string }>,
    };
  }

  if (type === "pieSplit") {
    const parts = Array.isArray(v.parts)
      ? v.parts
          .map((p) => {
            if (!p || typeof p !== "object") return null;
            const o = p as Record<string, unknown>;
            return {
              label: String(o.label || ""),
              value: Number(o.value || 1),
              display: String(o.display || o.amount || o.value || ""),
              color: o.color ? String(o.color) : undefined,
            };
          })
          .filter((p) => p && p.label)
      : [];
    if (parts.length < 2) return null;
    return {
      type: "pieSplit",
      parts: parts as Array<{
        label: string;
        value: number;
        display: string;
        color?: string;
      }>,
    };
  }

  if (type === "processFlow" || type === "diagram") {
    const nodes = Array.isArray(v.nodes)
      ? v.nodes
          .map((n, i) => {
            if (!n || typeof n !== "object") return null;
            const node = n as Record<string, unknown>;
            const iconRaw = String(node.icon || "generic").toLowerCase();
            return {
              id: String(node.id || `n${i}`),
              label: String(node.label || "Step"),
              icon: (ICON_ALIASES[iconRaw] || "generic") as IconId,
              x: Math.min(100, Math.max(0, Number(node.x ?? 20 + i * 15) || 50)),
              y: Math.min(100, Math.max(0, Number(node.y ?? 50) || 50)),
            };
          })
          .filter(Boolean)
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
      type: "processFlow",
      nodes: nodes as z.infer<typeof ProcessNodeSchema>[],
      edges: edges as Array<{ from: string; to: string; label?: string }>,
    };
  }

  if (type === "labeledDiagram") {
    const illustrationRaw = String(v.illustration || v.icon || "leaf").toLowerCase();
    const labels = Array.isArray(v.labels)
      ? v.labels
          .map((l) => {
            if (!l || typeof l !== "object") return null;
            const o = l as Record<string, unknown>;
            return {
              text: String(o.text || o.label || ""),
              x: Number(o.x ?? 50),
              y: Number(o.y ?? 20),
            };
          })
          .filter((l) => l && l.text)
      : [];
    return {
      type: "labeledDiagram",
      illustration: (ICON_ALIASES[illustrationRaw] || "leaf") as IconId,
      labels: labels as Array<{ text: string; x: number; y: number }>,
    };
  }

  if (type === "graph") {
    const points = Array.isArray(v.points)
      ? v.points
          .map((p) => {
            if (!p || typeof p !== "object") return null;
            const o = p as Record<string, unknown>;
            return { x: Number(o.x), y: Number(o.y) };
          })
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
      : [];
    if (points.length < 2) return null;
    return {
      type: "graph",
      xLabel: String(v.xLabel || "x"),
      yLabel: String(v.yLabel || "y"),
      points: points as Array<{ x: number; y: number }>,
    };
  }

  if (type === "keyIdea" || type === "key_point") {
    const text = String(v.text || v.content || v.caption || "").trim();
    if (!text) return null;
    return {
      type: "keyIdea",
      text: clipWords(text, 18),
      emoji: String(v.emoji || "💡"),
    };
  }

  if (type === "mistakeAlert") {
    return {
      type: "mistakeAlert",
      wrong: String(v.wrong || v.mistake || "Common slip"),
      right: String(v.right || v.fix || "Correct idea"),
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

function normalizeScene(raw: unknown): VisualScene | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const narration = String(
    s.narration || s.script || s.voiceover || "",
  ).trim();
  if (!narration) return null;

  const visualRaw =
    s.visual && typeof s.visual === "object"
      ? s.visual
      : {
          type: s.type,
          steps: s.steps,
          nodes: s.nodes,
          edges: s.edges,
          rows: s.rows,
          left: s.left,
          right: s.right,
          parts: s.parts,
          points: s.points,
          labels: s.labels,
          text: s.text,
          question: s.question,
          options: s.options,
          answer: s.answer,
          debits: s.debits,
          credits: s.credits,
          title: s.accountTitle,
        };

  let visual = normalizeVisual(visualRaw);
  if (!visual) {
    visual = {
      type: "keyIdea",
      text: clipWords(narration, 12),
      emoji: "💡",
    };
  }

  const title = clipWords(String(s.title || s.heading || ""), 6) || undefined;
  const onScreen =
    clipWords(String(s.onScreen || s.caption || title || ""), 12) || undefined;

  const beats = Array.isArray(s.beats)
    ? s.beats
        .map((b) => {
          if (!b || typeof b !== "object") return null;
          const o = b as Record<string, unknown>;
          return {
            atSec: Number(o.atSec ?? o.at ?? 0) || 0,
            focus: o.focus ? String(o.focus) : undefined,
          };
        })
        .filter(Boolean)
    : [];

  return {
    narration,
    title,
    onScreen,
    beats: beats as Array<{ atSec: number; focus?: string }>,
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

export function softNormalizeVisualPlan(
  raw: unknown,
): VisualLessonPlan | null {
  try {
    const obj =
      raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const scenes = Array.isArray(obj.scenes)
      ? obj.scenes
      : Array.isArray(obj.slides)
        ? obj.slides
        : [];
    const normalized = scenes
      .map((scene) => normalizeScene(scene))
      .filter((s): s is VisualScene => Boolean(s));
    if (!normalized.length) return null;
    const cleaned = {
      title: String(obj.title || "Visual lesson"),
      language: (obj.language === "ur" ? "ur" : "en") as "en" | "ur",
      answerChecked: obj.answerChecked !== false,
      subjectHint: obj.subjectHint ? String(obj.subjectHint) : undefined,
      scenes: normalized.slice(0, 18),
    };
    return cleaned as VisualLessonPlan;
  } catch {
    return null;
  }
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
      console.warn(
        `[visual:normalize] dropped scene[${i}]`,
        JSON.stringify(scene).slice(0, 200),
      );
    }
    return out;
  });
  const cleaned = {
    title: String(obj.title || "Visual lesson"),
    language: (obj.language === "ur" ? "ur" : "en") as "en" | "ur",
    answerChecked: obj.answerChecked !== false,
    subjectHint: obj.subjectHint ? String(obj.subjectHint) : undefined,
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
