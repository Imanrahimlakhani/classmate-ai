"use client";

import { useEffect, useMemo, useState } from "react";
import { getVideoGeneration, retryVideoGeneration } from "@/lib/api/client";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { normalizeVisualPlan } from "@/lib/schemas/visualLesson";
import { VisualLesson } from "@/components/visual/VisualLesson";
import { Spinner } from "@/components/ui/Spinner";
import { Button } from "@/components/ui/Button";
import { friendlyAiError } from "@/lib/ai/errors";
import { cn } from "@/lib/utils";

const PHASE_LABELS: Record<string, string> = {
  QUEUED: "Planning scenes",
  PROCESSING: "Planning scenes",
  PLANNING: "Planning scenes",
  VERIFYING: "Verifying math",
  VOICING: "Recording voice",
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
  slow,
  progressPct,
  progressLabel,
}: {
  status: string;
  error: string | null;
  slow: boolean;
  progressPct: number | null;
  progressLabel: string | null;
}) {
  const activeStep = useMemo(() => stepIndexForStatus(status), [status]);
  const pct = Math.max(0, Math.min(100, progressPct ?? 0));
  return (
    <div className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-3">
        <Spinner size="sm" label="Building visual lesson" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Building your visual lesson…</p>
          <p className="text-xs text-foreground-muted mt-0.5">
            {progressLabel || PHASE_LABELS[status] || "Working"}…
            {progressPct != null ? ` ${pct}%` : ""}
          </p>
        </div>
        {progressPct != null ? (
          <span className="shrink-0 text-sm font-semibold tabular-nums text-sky-700">
            {pct}%
          </span>
        ) : null}
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-sky-500 transition-[width] duration-300"
          style={{ width: `${pct || Math.max(8, (activeStep + 1) * 20)}%` }}
        />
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
      {slow ? (
        <p className="text-xs text-amber-800 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
          Taking longer than usual — still working. You can keep this tab open.
        </p>
      ) : null}
      {error ? (
        <p className="text-xs text-foreground-muted">Status: {error}</p>
      ) : null}
    </div>
  );
}

export function VisualLessonHost({
  generationId,
  initialPlan,
  onStatusChange,
  lessonId,
}: {
  generationId: string;
  initialPlan?: VisualLessonPlan | null;
  onStatusChange?: (status: string) => void;
  lessonId?: string;
}) {
  const [status, setStatus] = useState(initialPlan ? "COMPLETED" : "QUEUED");
  const [plan, setPlan] = useState<VisualLessonPlan | null>(initialPlan ?? null);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [activeGenerationId, setActiveGenerationId] = useState(generationId);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  useEffect(() => {
    setActiveGenerationId(generationId);
  }, [generationId]);

  useEffect(() => {
    if (initialPlan) {
      setPlan(initialPlan);
      setStatus("COMPLETED");
      setProgressPct(100);
      return;
    }
    if (!activeGenerationId) {
      setStatus("QUEUED");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    async function poll() {
      try {
        const res = await getVideoGeneration(activeGenerationId);
        if (cancelled) return;
        setStatus(res.status);
        onStatusChange?.(res.status);
        if (typeof res.progressPct === "number") setProgressPct(res.progressPct);
        if (res.progressLabel) setProgressLabel(res.progressLabel);
        if (Date.now() - startedAt > 45_000) setSlow(true);

        const canPlayPartial =
          Boolean(res.visualPlan) &&
          (res.status === "COMPLETED" ||
            res.partialReady ||
            (typeof res.readySceneCount === "number" && res.readySceneCount >= 1));

        if (res.visualPlan && canPlayPartial) {
          try {
            const raw = res.visualPlan as VisualLessonPlan;
            if (
              res.status !== "COMPLETED" &&
              Array.isArray(raw.scenes) &&
              raw.scenes.length >= 1 &&
              raw.scenes.length < 3
            ) {
              setPlan({
                title: raw.title || "Visual lesson",
                language: raw.language === "ur" ? "ur" : "en",
                answerChecked: raw.answerChecked !== false,
                scenes: raw.scenes,
              });
            } else {
              setPlan(normalizeVisualPlan(res.visualPlan));
            }
          } catch (err) {
            setError(
              friendlyAiError(
                err instanceof Error ? err.message : "Invalid visual lesson plan.",
              ),
            );
          }
        }
        if (res.errorMessage) setError(friendlyAiError(res.errorMessage));
        if (res.status === "COMPLETED" && res.visualPlan) return;
        if (res.status === "FAILED" || res.status === "REFUNDED") return;
        timer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;
        setError(friendlyAiError(err));
        timer = setTimeout(poll, 4000);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeGenerationId, initialPlan, onStatusChange]);

  async function handleRetry() {
    if (!lessonId) {
      setError("Reload the lesson page, then tap Retry.");
      return;
    }
    setRetrying(true);
    setError(null);
    setSlow(false);
    setPlan(null);
    setProgressPct(0);
    setProgressLabel(null);
    try {
      const res = await retryVideoGeneration(lessonId);
      setActiveGenerationId(res.generationId);
      setStatus(res.status || "QUEUED");
    } catch (err) {
      setError(friendlyAiError(err));
      setStatus("FAILED");
    } finally {
      setRetrying(false);
    }
  }

  if (plan && (status === "COMPLETED" || status === "VOICING" || status === "RECORDING")) {
    if (status === "COMPLETED" || (plan.scenes?.length ?? 0) >= 1) {
      return (
        <div className="space-y-3">
          {status !== "COMPLETED" ? (
            <p className="text-xs text-sky-800 rounded-xl bg-sky-50 border border-sky-100 px-3 py-2 flex items-center justify-between gap-2">
              <span>
                Playing first scenes while we finish the rest…
                {progressLabel ? ` ${progressLabel}` : ""}
              </span>
              {progressPct != null ? (
                <span className="font-semibold tabular-nums">{Math.round(progressPct)}%</span>
              ) : null}
            </p>
          ) : null}
          <VisualLesson plan={plan} />
        </div>
      );
    }
  }

  if (status === "FAILED" || status === "REFUNDED") {
    return (
      <div
        className="rounded-2xl border border-red-100 bg-red-50 p-4 space-y-3"
        role="alert"
      >
        <p className="text-sm text-red-700">
          {error || "Visual lesson generation failed. Credits were refunded."}
        </p>
        <Button
          type="button"
          size="sm"
          loading={retrying}
          onClick={() => void handleRetry()}
        >
          Retry (free)
        </Button>
      </div>
    );
  }

  return (
    <BuildingPanel
      status={status}
      error={error}
      slow={slow}
      progressPct={progressPct}
      progressLabel={progressLabel}
    />
  );
}
