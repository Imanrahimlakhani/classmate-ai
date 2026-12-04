"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from "lucide-react";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { EquationStepsScene } from "@/components/visual/scenes/EquationStepsScene";
import { DiagramScene } from "@/components/visual/scenes/DiagramScene";
import { KeyPointScene } from "@/components/visual/scenes/KeyPointScene";
import { QuizScene } from "@/components/visual/scenes/QuizScene";

export function VisualLesson({
  plan,
  className,
}: {
  plan: VisualLessonPlan;
  className?: string;
}) {
  const scenes = plan.scenes;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);
  const [quizGate, setQuizGate] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const scene = scenes[index];
  const isLast = index >= scenes.length - 1;
  const isQuiz = scene?.visual.type === "quiz";

  const totalDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + (s.durationSec || 4), 0),
    [scenes],
  );

  const elapsedBefore = useMemo(
    () =>
      scenes
        .slice(0, index)
        .reduce((sum, s) => sum + (s.durationSec || 4), 0),
    [scenes, index],
  );

  const stopRaf = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const goTo = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(scenes.length - 1, next));
      setIndex(clamped);
      setProgress(0);
      setQuizGate(scenes[clamped]?.visual.type === "quiz");
      setPlaying(scenes[clamped]?.visual.type !== "quiz");
    },
    [scenes],
  );

  useEffect(() => {
    stopRaf();
    const audio = audioRef.current;
    if (!audio || !scene) return;
    audio.pause();
    audio.src = scene.audioUrl || "";
    audio.playbackRate = speed;
    setProgress(0);

    if (scene.visual.type === "quiz") {
      setQuizGate(true);
      setPlaying(false);
      return;
    }

    if (playing && scene.audioUrl) {
      void audio.play().catch(() => setPlaying(false));
    } else if (playing && !scene.audioUrl) {
      const duration = (scene.durationSec || 4) * 1000;
      const started = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - started) / duration);
        setProgress(p);
        if (p >= 1) {
          if (index < scenes.length - 1) goTo(index + 1);
          else setPlaying(false);
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => stopRaf();
  }, [index, scene, speed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
    if (playing && !quizGate && scene?.audioUrl) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }, [playing, quizGate, speed, scene?.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      if (!audio.duration || !Number.isFinite(audio.duration)) return;
      setProgress(audio.currentTime / audio.duration);
    };
    const onEnded = () => {
      setProgress(1);
      if (index < scenes.length - 1) {
        goTo(index + 1);
      } else {
        setPlaying(false);
      }
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, [goTo, index, scenes.length]);

  const overallProgress =
    totalDuration > 0
      ? (elapsedBefore + progress * (scene?.durationSec || 4)) / totalDuration
      : 0;

  function togglePlay() {
    if (quizGate) return;
    setPlaying((p) => !p);
  }

  function cycleSpeed() {
    setSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 1.5 : 1));
  }

  if (!scene) return null;

  return (
    <div
      className={cn(
        "flex flex-col rounded-3xl border border-slate-200 shadow-[var(--shadow-soft)] overflow-hidden",
        className,
      )}
      dir={plan.language === "ur" ? "rtl" : "ltr"}
    >
      <audio ref={audioRef} preload="auto" playsInline />

      {/* Stage grows with content — no fixed aspect-ratio crop */}
      <div className="bg-[radial-gradient(circle_at_20%_20%,#fff7ed,transparent_45%),radial-gradient(circle_at_80%_10%,#e0f2fe,transparent_40%),linear-gradient(160deg,#f8fafc,#eef2ff)] px-3 pt-3 sm:px-5 sm:pt-5">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">
              Visual lesson
            </p>
            <h3 className="font-[family-name:var(--font-hand)] text-lg sm:text-xl text-slate-800 leading-tight">
              {plan.title}
            </h3>
          </div>
          {isLast && plan.answerChecked ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 text-xs font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Answer checked ✓
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-1 text-xs text-slate-500">
              {index + 1}/{scenes.length}
            </span>
          )}
        </div>

        <div className="rounded-2xl bg-white/50 border border-white/70 min-h-[220px] sm:min-h-[280px] max-h-[min(62vh,560px)] overflow-y-auto overscroll-contain">
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              className="min-h-[220px] sm:min-h-[280px] p-3 sm:p-5"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.28 }}
            >
              {scene.visual.type === "equation_steps" ? (
                <EquationStepsScene
                  visual={scene.visual}
                  playing={playing}
                  progress={progress}
                />
              ) : null}
              {scene.visual.type === "diagram" ? (
                <div className="relative h-[260px] sm:h-[320px] w-full">
                  <DiagramScene visual={scene.visual} progress={progress} />
                </div>
              ) : null}
              {scene.visual.type === "key_point" ? (
                <KeyPointScene visual={scene.visual} />
              ) : null}
              {scene.visual.type === "quiz" ? (
                <QuizScene
                  visual={scene.visual}
                  onResolved={() => {
                    setQuizGate(false);
                    window.setTimeout(() => {
                      if (index < scenes.length - 1) goTo(index + 1);
                      else setPlaying(false);
                    }, 900);
                  }}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="bg-surface px-3 sm:px-4 py-3 space-y-2 border-t border-border">
        <p className="text-sm text-slate-700 min-h-[2.5rem] leading-snug">
          {scene.narration}
        </p>
        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-sky-500 transition-[width] duration-150"
            style={{ width: `${Math.round(overallProgress * 100)}%` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label="Previous scene"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={togglePlay}
              disabled={isQuiz && quizGate}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => goTo(index + 1)}
              disabled={isLast || (isQuiz && quizGate)}
              aria-label="Next scene"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <button
            type="button"
            onClick={cycleSpeed}
            className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-background"
            aria-label="Playback speed"
          >
            {speed}×
          </button>
        </div>
      </div>
    </div>
  );
}
