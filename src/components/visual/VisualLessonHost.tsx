"use client";

import { useEffect, useMemo, useState } from "react";
import { getVideoGeneration } from "@/lib/api/client";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { normalizeVisualPlan } from "@/lib/schemas/visualLesson";
import { VisualLesson } from "@/components/visual/VisualLesson";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/utils";

const PHASE_LABELS: Record<string, string> = {
  QUEUED: "Planning scenes",
  PROCESSING: "Planning scenes",
  PLANNING: "Planning scenes",
  VERIFYING: "Verifying math",
  RECORDING: "Recording voice",
  RENDERING: "Recording voice",
  UPLOADING: "Recording voice",
  COMPLETED: "Ready",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

const STEPS = [
  "Planning scenes",
  "Verifying math",
  "Recording voice",
  "Ready",
] as const;

function stepIndexForStatus(status: string): number {
  const label = PHASE_LABELS[status] || "Planning scenes";
  const idx = STEPS.indexOf(label as (typeof STEPS)[number]);
  return idx >= 0 ? idx : 0;
}

function BuildingPanel({
  status,
  error,
}: {
  status: string;
  error: string | null;
}) {
  const activeStep = useMemo(() => stepIndexForStatus(status), [status]);
  return (
    <div className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <Spinner size="sm" label="Building visual lesson" />
        <div>
          <p className="text-sm font-medium">Building your visual lesson…</p>
          <p className="text-xs text-foreground-muted mt-0.5">
            {PHASE_LABELS[status] || "Working"}…
          </p>
        </div>
      </div>
      <ol className="space-y-2">
        {STEPS.map((label, i) => {
          const done = i < activeStep || status === "COMPLETED";
          const current = i === activeStep && status !== "COMPLETED";
          return (
            <li
              key={label}
              className={cn(
                "flex items-center gap-2 text-sm rounded-xl px-3 py-2 border",
                done && "border-emerald-200 bg-emerald-50 text-emerald-800",
                current && "border-sky-200 bg-sky-50 text-sky-800",
                !done && !current && "border-border text-foreground-muted",
              )}
            >
              <span className="text-xs font-semibold w-5">{i + 1}</span>
              {label}
              {current ? (
                <span className="ml-auto text-[10px] uppercase tracking-wide">
                  now
                </span>
              ) : null}
              {done ? <span className="ml-auto text-emerald-600">✓</span> : null}
            </li>
          );
        })}
      </ol>
      {error ? (
        <p className="text-xs text-amber-700">Still working… {error}</p>
      ) : null}
    </div>
  );
}

export function VisualLessonHost({
  generationId,
  initialPlan,
  onStatusChange,
}: {
  generationId: string;
  initialPlan?: VisualLessonPlan | null;
  onStatusChange?: (status: string) => void;
}) {
  const [status, setStatus] = useState(initialPlan ? "COMPLETED" : "QUEUED");
  const [plan, setPlan] = useState<VisualLessonPlan | null>(initialPlan ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPlan) {
      setPlan(initialPlan);
      setStatus("COMPLETED");
      return;
    }
    if (!generationId) {
      setStatus("QUEUED");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const res = await getVideoGeneration(generationId);
        if (cancelled) return;
        setStatus(res.status);
        onStatusChange?.(res.status);
        if (res.visualPlan) {
          try {
            setPlan(normalizeVisualPlan(res.visualPlan));
          } catch (err) {
            setError(
              err instanceof Error ? err.message : "Invalid visual lesson plan.",
            );
          }
        }
        if (res.errorMessage) setError(res.errorMessage);
        if (res.status === "COMPLETED" && res.visualPlan) return;
        if (res.status === "FAILED" || res.status === "REFUNDED") return;
        timer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load lesson");
        timer = setTimeout(poll, 4000);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [generationId, initialPlan, onStatusChange]);

  if (plan && status === "COMPLETED") {
    return <VisualLesson plan={plan} />;
  }

  if (status === "FAILED" || status === "REFUNDED") {
    return (
      <p
        className="text-sm text-red-600 rounded-2xl border border-red-100 bg-red-50 p-4"
        role="alert"
      >
        {error || "Visual lesson generation failed. Credits were refunded."}
      </p>
    );
  }

  return <BuildingPanel status={status} error={error} />;
}
