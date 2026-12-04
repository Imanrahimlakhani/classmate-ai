export const AGENT_STEP_IDS = [
  "understand",
  "plan",
  "solve",
  "explain",
  "check",
] as const;

export type AgentStepId = (typeof AGENT_STEP_IDS)[number];

export type AgentStepStatus = "pending" | "active" | "completed" | "skipped";

export type AgentToolTrace = {
  name: string;
  summary: string;
};

export type AgentStepState = {
  id: AgentStepId;
  title: string;
  description: string;
  status: AgentStepStatus;
  detail?: string;
  tools?: AgentToolTrace[];
};

export type AgentProgressEvent =
  | {
      type: "step";
      id: AgentStepId;
      status: AgentStepStatus;
      title?: string;
      detail?: string;
      tool?: AgentToolTrace;
    }
  | {
      type: "status";
      message: string;
    }
  | {
      type: "lesson";
      lessonId: string;
      preview: {
        subject: string;
        topic: string;
        extractedQuestion: string;
        sections: Array<{ heading: string; body: string }>;
        finalAnswer: string;
        mode?: "answer" | "guide" | "explain";
        intro?: string;
        keyIdeas?: string[];
      };
    }
  | {
      type: "complete";
      lessonId: string;
    }
  | {
      type: "error";
      message: string;
    }
  | {
      type: "input_assess";
      assessment: {
        readable: boolean;
        issues: string[];
        extractedText: string;
        confidence: number;
      };
    };

export const DEFAULT_AGENT_STEPS: AgentStepState[] = [
  {
    id: "understand",
    title: "Understanding your question",
    description: "Reading the text or photo you sent.",
    status: "pending",
  },
  {
    id: "plan",
    title: "Planning your lesson",
    description: "Identifying the topic and concepts needed.",
    status: "pending",
  },
  {
    id: "solve",
    title: "Solving and checking",
    description: "Using calculation tools and verification.",
    status: "pending",
  },
  {
    id: "explain",
    title: "Preparing your explanation",
    description: "Adapting the teaching style to the question.",
    status: "pending",
  },
  {
    id: "check",
    title: "Checking your understanding",
    description: "Preparing a short follow-up exercise.",
    status: "pending",
  },
];

export type AgentProgressHandler = (event: Extract<
  AgentProgressEvent,
  { type: "step" | "status" }
>) => void;

/** Safe, short tool summaries — never dump private chain-of-thought. */
export function summarizeToolUse(
  name: string,
  args: Record<string, unknown>,
  result: unknown,
): string {
  const r = result as Record<string, unknown> | null;
  switch (name) {
    case "calculator":
      if (r?.error) return `Calculator skipped: ${String(r.error)}`.slice(0, 120);
      return `${String(args.expression ?? "?")} → ${String(r?.result ?? "?")}`;
    case "symbolic_math":
    case "symbolicMath":
      return `${String(args.operation ?? "simplify")} ${String(args.expression ?? "")} → ${String(r?.result ?? "?")}`.slice(
        0,
        120,
      );
    case "verify_arithmetic":
    case "verifyArithmetic": {
      const checks = Array.isArray(r)
        ? r
        : Array.isArray((r as { results?: unknown })?.results)
          ? ((r as { results: unknown[] }).results as unknown[])
          : [];
      const ok = checks.filter(
        (c) => c && typeof c === "object" && (c as { matches?: boolean }).matches,
      ).length;
      return `Verified ${ok}/${checks.length || "?"} arithmetic step(s)`;
    }
    case "lesson_planner_notes":
      return `Plan: ${String(args.subject ?? "Subject")} · ${String(args.topic ?? "topic")}`;
    case "answer_verifier_notes":
      return `Verification: ${String(args.status ?? "UNVERIFIED")}`;
    case "extractQuestionFromImage":
      return "Vision pass noted (image read by the teaching model)";
    default:
      return `Ran ${name}`;
  }
}

export function applyProgressEvent(
  steps: AgentStepState[],
  event: Extract<AgentProgressEvent, { type: "step" }>,
): AgentStepState[] {
  return steps.map((step) => {
    if (step.id !== event.id) {
      // When a later step becomes active, mark earlier pending as completed if still active
      return step;
    }
    const tools = event.tool
      ? [...(step.tools || []), event.tool].slice(-6)
      : step.tools;
    return {
      ...step,
      status: event.status,
      detail: event.detail ?? step.detail,
      title: event.title ?? step.title,
      tools,
    };
  });
}

/** Advance pipeline: complete previous actives when moving forward. */
export function advanceSteps(
  steps: AgentStepState[],
  activeId: AgentStepId,
  detail?: string,
): AgentStepState[] {
  const activeIndex = AGENT_STEP_IDS.indexOf(activeId);
  return steps.map((step, index) => {
    if (index < activeIndex && step.status !== "skipped") {
      return { ...step, status: "completed" as const };
    }
    if (step.id === activeId) {
      return {
        ...step,
        status: "active" as const,
        detail: detail ?? step.detail,
      };
    }
    return step;
  });
}
