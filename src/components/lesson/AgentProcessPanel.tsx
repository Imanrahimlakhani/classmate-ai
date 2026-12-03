"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Circle, Loader2, Sparkles } from "lucide-react";
import {
  DEFAULT_AGENT_STEPS,
  applyProgressEvent,
  advanceSteps,
  type AgentProgressEvent,
  type AgentStepState,
} from "@/lib/agent/progress";
import { cn } from "@/lib/utils";

export function createInitialAgentSteps(): AgentStepState[] {
  return DEFAULT_AGENT_STEPS.map((s) => ({ ...s, tools: [] }));
}

export function reduceAgentSteps(
  steps: AgentStepState[],
  event: AgentProgressEvent,
): AgentStepState[] {
  if (event.type === "step") {
    let next = advanceSteps(
      steps,
      event.id,
      event.status === "active" ? event.detail : undefined,
    );
    next = applyProgressEvent(next, event);
    // Ensure completed status sticks when event says completed
    if (event.status === "completed" || event.status === "skipped") {
      next = next.map((s) =>
        s.id === event.id
          ? {
              ...s,
              status: event.status,
              detail: event.detail ?? s.detail,
            }
          : s,
      );
    }
    return next;
  }
  return steps;
}

export interface AgentProcessPanelProps {
  steps: AgentStepState[];
  statusMessage?: string | null;
  error?: string | null;
  open?: boolean;
  className?: string;
}

export function AgentProcessPanel({
  steps,
  statusMessage,
  error,
  open: openProp,
  className,
}: AgentProcessPanelProps) {
  const working = steps.some((s) => s.status === "active");
  const done =
    !working &&
    steps.every((s) => s.status === "completed" || s.status === "skipped");
  const [open, setOpen] = useState(openProp ?? true);

  const headline = useMemo(() => {
    if (error) return "Something went wrong";
    if (done) return "Lesson ready";
    if (working) return "ClassMate AI is working";
    return "Learning process";
  }, [error, done, working]);

  const active = steps.find((s) => s.status === "active");

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface overflow-hidden",
        className,
      )}
    >
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-background/60"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex items-center gap-2 min-w-0">
          {working ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          ) : done ? (
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <Sparkles className="h-4 w-4 text-primary shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{headline}</p>
            <p className="text-xs text-foreground-muted truncate">
              {error ||
                statusMessage ||
                active?.detail ||
                active?.title ||
                "Expand to see agent actions"}
            </p>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-foreground-muted transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <ol className="border-t border-border px-4 py-3 space-y-3">
          {steps.map((step) => (
            <li key={step.id} className="flex gap-3">
              <div className="mt-0.5 shrink-0">
                {step.status === "completed" ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3 w-3" />
                  </span>
                ) : step.status === "active" ? (
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                ) : step.status === "skipped" ? (
                  <Circle className="h-5 w-5 text-foreground-muted/50" />
                ) : (
                  <Circle className="h-5 w-5 text-foreground-muted/40" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{step.title}</p>
                  <span className="text-[11px] uppercase tracking-wide text-foreground-muted">
                    {step.status === "active"
                      ? "Working"
                      : step.status === "completed"
                        ? "Completed"
                        : step.status === "skipped"
                          ? "Skipped"
                          : "Waiting"}
                  </span>
                </div>
                <p className="text-xs text-foreground-muted mt-0.5">
                  {step.detail || step.description}
                </p>
                {step.tools && step.tools.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {step.tools.map((tool, index) => (
                      <li
                        key={`${tool.name}-${index}`}
                        className="rounded-lg bg-background border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                      >
                        <span className="text-primary font-semibold">
                          {tool.name}
                        </span>
                        <span className="text-foreground-muted"> · </span>
                        {tool.summary}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
