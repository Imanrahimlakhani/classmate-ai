"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getVideoGeneration, retryVideoGeneration } from "@/lib/api/client";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { softNormalizeVisualPlan } from "@/lib/schemas/visualLesson";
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
  const highWaterRef = useRef(initialPlan ? 100 : 5);
  const phaseRankRef = useRef(0);

  useEffect(() => {
    setActiveGenerationId(generationId);
  }, [generationId]);

  useEffect(() => {
    if (initialPlan) {
      setPlan(initialPlan);
      setDraftPlan(initialPlan);
      setStatus("COMPLETED");
      setProgressPct(100);
      highWaterRef.current = 100;
      return;
    }
    if (!activeGenerationId) {
      setStatus("QUEUED");
      setProgressPct(5);
      highWaterRef.current = 5;
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    const phaseRank = (s: string) => {
      const u = s.toUpperCase();
      if (u === "FAILED" || u === "REFUNDED") return 90;
      if (u === "COMPLETED") return 80;
      if (u === "VOICING" || u === "RECORDING") return 50;
      if (u === "VERIFYING") return 40;
      if (u === "PLANNING" || u === "PROCESSING") return 30;
      if (u === "QUEUED") return 10;
      return 0;
    };

    async function poll() {
      try {
        const res = await getVideoGeneration(activeGenerationId);
        if (cancelled) return;

        const nextRank = phaseRank(res.status);
        // Never move phase labels backwards (except into failed)
        if (
          nextRank >= phaseRankRef.current ||
          res.status === "FAILED" ||
          res.status === "REFUNDED"
        ) {
          phaseRankRef.current = nextRank;
          setStatus(res.status);
          onStatusChange?.(res.status);
        }

        if (typeof res.progressPct === "number") {
          const next = Math.max(highWaterRef.current, res.progressPct);
          // Cap below 100 until truly completed so we never stick at 100% on error
          const capped =
            res.status === "COMPLETED"
              ? next
              : res.status === "FAILED" || res.status === "REFUNDED"
                ? Math.min(next, 95)
                : Math.min(next, 99);
          highWaterRef.current = capped;
          setProgressPct(capped);
        }
        if (res.progressLabel) setProgressLabel(res.progressLabel);
        if (typeof res.readySceneCount === "number") {
          setReadySceneCount(res.readySceneCount);
        }
        if (Date.now() - startedAt > 60_000) setSlow(true);

        if (res.visualPlan) {
          const normalized = softNormalizeVisualPlan(res.visualPlan);
          if (normalized && normalized.scenes.length >= 1) {
            setDraftPlan(normalized);
            const canPlayPartial =
              res.status === "COMPLETED" ||
              res.partialReady ||
              (typeof res.readySceneCount === "number" &&
                res.readySceneCount >= 1);
            if (canPlayPartial) {
              if (
                res.status === "COMPLETED" &&
                normalized.scenes.length >= 3 &&
                !plan
              ) {
                setShowReadyBurst(true);
                window.setTimeout(() => setShowReadyBurst(false), 1400);
              }
              if (
                res.status === "COMPLETED" &&
                normalized.scenes.length < 3
              ) {
                setError(
                  "Visual lesson was incomplete. Tap Retry (free).",
                );
                setStatus("FAILED");
                setProgressPct(Math.min(highWaterRef.current, 95));
              } else {
                setPlan(normalized);
                setError(null);
              }
            }
          }
        }
        if (res.errorMessage && res.status !== "COMPLETED") {
          setError(friendlyAiError(res.errorMessage));
        }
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
    highWaterRef.current = 5;
    phaseRankRef.current = 0;
    setProgressPct(5);
    setProgressLabel(null);
    setReadySceneCount(null);
    try {
      const res = await retryVideoGeneration(lessonId);
      setActiveGenerationId(res.generationId);
      setStatus(res.status || "QUEUED");
      if (typeof window !== "undefined" && lessonId) {
        const url = new URL(window.location.href);
        url.searchParams.set("visual", "1");
        url.searchParams.set("gid", res.generationId);
        window.history.replaceState({}, "", url.toString());
      }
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
      title: s.title || s.onScreen || "Scene",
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
        progressPct={Math.min(progressPct ?? 90, 95)}
        language={language}
        subject={subject}
        error={error || "Visual lesson generation failed. Tap Retry (free)."}
        onRetry={() => void handleRetry()}
        retrying={retrying}
        questionPreview={questionPreview}
      />
    );
  }

  // Never show Ready/100% while still loading — even if a stale error string exists
  return (
    <div className="space-y-3">
      <TeacherPrepStage
        status={status}
        phase={phase === "ready" ? "voicing" : phase}
        progressPct={Math.min(progressPct ?? 8, 99)}
        progressLabel={progressLabel}
        language={language}
        subject={subject}
        questionPreview={questionPreview}
        sneakPeek={peek}
        scenes={storyboard}
        readySceneCount={readySceneCount}
        slow={slow}
        onOpenNotes={onOpenNotes}
        error={error && status !== "COMPLETED" ? error : null}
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
