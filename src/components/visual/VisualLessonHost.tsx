"use client";

import { useEffect, useMemo, useState } from "react";
import { getVideoGeneration, retryVideoGeneration } from "@/lib/api/client";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { normalizeVisualPlan } from "@/lib/schemas/visualLesson";
import { VisualLesson } from "@/components/visual/VisualLesson";
import { Button } from "@/components/ui/Button";
import { friendlyAiError } from "@/lib/ai/errors";
import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";
import { mapStatusToPhase } from "@/lib/teacher/prepCopy";

export function VisualLessonHost({
  generationId,
  initialPlan,
  onStatusChange,
  lessonId,
  language = "en",
  subject = "General",
  questionPreview,
  sneakPeek,
  onOpenNotes,
}: {
  generationId: string;
  initialPlan?: VisualLessonPlan | null;
  onStatusChange?: (status: string) => void;
  lessonId?: string;
  language?: "en" | "ur";
  subject?: string;
  questionPreview?: string;
  sneakPeek?: string | null;
  onOpenNotes?: () => void;
}) {
  const [status, setStatus] = useState(initialPlan ? "COMPLETED" : "QUEUED");
  const [plan, setPlan] = useState<VisualLessonPlan | null>(initialPlan ?? null);
  const [draftPlan, setDraftPlan] = useState<VisualLessonPlan | null>(
    initialPlan ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [activeGenerationId, setActiveGenerationId] = useState(generationId);
  const [progressPct, setProgressPct] = useState<number | null>(
    initialPlan ? 100 : 5,
  );
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [readySceneCount, setReadySceneCount] = useState<number | null>(
    initialPlan ? initialPlan.scenes.length : null,
  );
  const [showReadyBurst, setShowReadyBurst] = useState(false);

  useEffect(() => {
    setActiveGenerationId(generationId);
  }, [generationId]);

  useEffect(() => {
    if (initialPlan) {
      setPlan(initialPlan);
      setDraftPlan(initialPlan);
      setStatus("COMPLETED");
      setProgressPct(100);
      return;
    }
    if (!activeGenerationId) {
      setStatus("QUEUED");
      setProgressPct(5);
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
        if (typeof res.readySceneCount === "number") {
          setReadySceneCount(res.readySceneCount);
        }
        if (Date.now() - startedAt > 60_000) setSlow(true);

        if (res.visualPlan) {
          try {
            const raw = res.visualPlan as VisualLessonPlan;
            const normalized: VisualLessonPlan | null =
              Array.isArray(raw.scenes) && raw.scenes.length >= 1
                ? raw.scenes.length < 3 && res.status !== "COMPLETED"
                  ? {
                      title: raw.title || "Visual lesson",
                      language: (raw.language === "ur" ? "ur" : "en") as "en" | "ur",
                      answerChecked: raw.answerChecked !== false,
                      scenes: raw.scenes,
                    }
                  : normalizeVisualPlan(res.visualPlan)
                : null;
            if (normalized) {
              setDraftPlan(normalized);
              const canPlayPartial =
                res.status === "COMPLETED" ||
                res.partialReady ||
                (typeof res.readySceneCount === "number" &&
                  res.readySceneCount >= 1);
              if (canPlayPartial) {
                if (res.status === "COMPLETED" && !plan) {
                  setShowReadyBurst(true);
                  window.setTimeout(() => setShowReadyBurst(false), 1400);
                }
                setPlan(normalized);
              }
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
  }, [activeGenerationId, initialPlan, onStatusChange]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleRetry() {
    if (!lessonId) {
      setError("Reload the lesson page, then tap Retry.");
      return;
    }
    setRetrying(true);
    setError(null);
    setSlow(false);
    setPlan(null);
    setDraftPlan(null);
    setProgressPct(5);
    setProgressLabel(null);
    setReadySceneCount(null);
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

  const storyboard = useMemo(() => {
    const src = draftPlan || plan;
    if (!src?.scenes?.length) return [];
    return src.scenes.map((s, i) => ({
      title: s.title || s.onScreen || s.visual.type,
      type: s.visual.type,
      voiced:
        Boolean(s.audioUrl || s.audioStoragePath) ||
        (typeof readySceneCount === "number" && i < readySceneCount),
    }));
  }, [draftPlan, plan, readySceneCount]);

  const phase = mapStatusToPhase(status);
  const peek =
    sneakPeek ||
    (draftPlan?.answerChecked
      ? draftPlan.scenes.find((s) => s.visual.type === "keyIdea")?.visual &&
        "text" in (draftPlan.scenes.find((s) => s.visual.type === "keyIdea")?.visual || {})
        ? String(
            (
              draftPlan.scenes.find((s) => s.visual.type === "keyIdea")
                ?.visual as { text?: string }
            ).text || "",
          )
        : null
      : null);

  if (plan && (status === "COMPLETED" || status === "VOICING" || status === "RECORDING")) {
    if (status === "COMPLETED" || (plan.scenes?.length ?? 0) >= 1) {
      return (
        <div className="space-y-3">
          {showReadyBurst || status !== "COMPLETED" ? (
            <TeacherPrepStage
              variant="compact"
              status={status}
              phase={status === "COMPLETED" ? "ready" : phase}
              progressPct={progressPct}
              progressLabel={
                status !== "COMPLETED"
                  ? progressLabel || "Playing first scenes while we finish…"
                  : "Your lesson is ready!"
              }
              language={language}
              subject={subject}
              scenes={storyboard}
              readySceneCount={readySceneCount}
              sneakPeek={peek}
            />
          ) : null}
          <VisualLesson plan={plan} />
        </div>
      );
    }
  }

  if (status === "FAILED" || status === "REFUNDED") {
    return (
      <TeacherPrepStage
        status={status}
        phase="failed"
        progressPct={progressPct}
        language={language}
        subject={subject}
        error={error || "Visual lesson generation failed. Credits were refunded."}
        onRetry={() => void handleRetry()}
        retrying={retrying}
        questionPreview={questionPreview}
      />
    );
  }

  return (
    <div className="space-y-3">
      <TeacherPrepStage
        status={status}
        phase={phase}
        progressPct={progressPct ?? 8}
        progressLabel={progressLabel}
        language={language}
        subject={subject}
        questionPreview={questionPreview}
        sneakPeek={peek}
        scenes={storyboard}
        readySceneCount={readySceneCount}
        slow={slow}
        onOpenNotes={onOpenNotes}
        error={error}
      />
      {!activeGenerationId ? (
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="ghost" disabled>
            Waiting to start…
          </Button>
        </div>
      ) : null}
    </div>
  );
}
