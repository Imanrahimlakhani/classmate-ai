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
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { VisualLessonPlan } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { SceneRenderer } from "@/components/visual/SceneRenderer";
import { stripRetiredPersonaNames } from "@/lib/lesson/sanitizeTeacherText";

/** Split on sentence boundaries; never after Rs. / e.g. / i.e. / Mr. etc. */
function splitNarrationSentences(narration: string): string[] {
  const protectedText = stripRetiredPersonaNames(narration)
    .replace(/\b(Rs|rs|e\.g|i\.e|Mr|Mrs|Ms|Dr|vs)\./gi, (_, a: string) =>
      `${a.replace(/\./g, "\u2024")}\u2024`,
    )
    .replace(/\b(Rs|rs)\u2024/g, "$1\u2024");
  return protectedText
    .split(/(?<=[.!?۔؟])\s+/)
    .map((s) => s.replace(/\u2024/g, ".").trim())
    .filter(Boolean);
}

function subtitleLines(narration: string, progress: number): string {
  const sentences = splitNarrationSentences(narration);
  if (!sentences.length) return "";
  const idx = Math.min(
    sentences.length - 1,
    Math.floor(progress * sentences.length),
  );
  const chunk = sentences[idx] || "";
  const words = chunk.split(/\s+/);
  if (words.length <= 18) return chunk;
  return `${words.slice(0, 18).join(" ")}…`;
}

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
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);
  const [quizGate, setQuizGate] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const seekRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<HTMLDivElement | null>(null);

  const scene = scenes[index];
  const isLast = index >= scenes.length - 1;
  const isQuiz = scene?.visual.type === "quiz";

  const sceneStarts = useMemo(() => {
    const starts: number[] = [];
    let t = 0;
    for (const s of scenes) {
      starts.push(t);
      t += s.durationSec || 4;
    }
    return starts;
  }, [scenes]);

  const totalDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + (s.durationSec || 4), 0),
    [scenes],
  );

  const elapsedBefore = sceneStarts[index] || 0;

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
    const onFs = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    stopRaf();
    const audio = audioRef.current;
    if (!audio || !scene) return;
    audio.pause();
    audio.src = scene.audioUrl || "";
    audio.playbackRate = speed;
    audio.muted = muted;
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
    audio.muted = muted;
    if (playing && !quizGate && scene?.audioUrl) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }, [playing, quizGate, speed, muted, scene?.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (!audio.duration || !Number.isFinite(audio.duration)) return;
      setProgress(audio.currentTime / audio.duration);
    };
    const onEnded = () => {
      setProgress(1);
      if (index < scenes.length - 1) goTo(index + 1);
      else setPlaying(false);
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

  const beatIndex = useMemo(() => {
    if (!scene?.beats?.length) return undefined;
    const t = progress * (scene.durationSec || 4);
    let idx = 0;
    for (let i = 0; i < scene.beats.length; i++) {
      if ((scene.beats[i]?.atSec || 0) <= t) idx = i;
    }
    return idx;
  }, [scene, progress]);

  function togglePlay() {
    if (quizGate) return;
    setPlaying((p) => !p);
  }

  function cycleSpeed() {
    setSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 0.75 : 1));
  }

  function replayScene() {
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    }
    setProgress(0);
    setPlaying(true);
  }

  async function toggleFullscreen() {
    const el = playerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Browser blocked fullscreen — ignore.
    }
  }

  function seekOverall(clientX: number) {
    const el = seekRef.current;
    if (!el || !totalDuration) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const target = ratio * totalDuration;
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      const dur = scenes[i]!.durationSec || 4;
      if (target <= acc + dur) {
        const local = (target - acc) / dur;
        setIndex(i);
        setProgress(local);
        setQuizGate(scenes[i]?.visual.type === "quiz");
        const audio = audioRef.current;
        if (audio && scenes[i]?.audioUrl) {
          audio.src = scenes[i]!.audioUrl!;
          const applySeek = () => {
            audio.currentTime = local * (audio.duration || dur);
            if (playing) void audio.play().catch(() => undefined);
          };
          if (audio.readyState >= 1) applySeek();
          else audio.addEventListener("loadedmetadata", applySeek, { once: true });
        }
        return;
      }
      acc += dur;
    }
  }

  if (!scene) return null;

  const title =
    scene.title ||
    scene.onScreen ||
    (scene.visual.type === "quiz" ? "Quick check" : plan.title);

  return (
    <div
      ref={playerRef}
      className={cn(
        "flex flex-col rounded-3xl border border-slate-200 shadow-[var(--shadow-soft)] bg-slate-950",
        fullscreen && "h-full min-h-[100dvh] w-full rounded-none border-0",
        className,
      )}
      dir={plan.language === "ur" ? "rtl" : "ltr"}
    >
      <audio ref={audioRef} preload="auto" playsInline />

      {/* Tall 16:9 stage with safe margins — content must never spill the frame */}
      <div
        className={cn(
          "relative w-full bg-[radial-gradient(circle_at_20%_15%,#1e293b,transparent_50%),linear-gradient(160deg,#0f172a,#1e293b)]",
          fullscreen
            ? "flex-1 min-h-0"
            : "aspect-video min-h-[min(52vh,420px)] sm:min-h-[min(58vh,520px)]",
        )}
      >
        <div className="absolute inset-0 flex flex-col p-2 sm:p-3 md:p-4">
          <div className="mb-1 flex shrink-0 items-start justify-between gap-2 px-1">
            <p className="truncate text-[11px] uppercase tracking-wide text-slate-400">
              {title}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">
                {index + 1}/{scenes.length}
              </span>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                aria-label={fullscreen ? "Exit full screen" : "Full screen"}
              >
                {fullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-gradient-to-b from-slate-50 to-white sm:rounded-2xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={index}
                className="absolute inset-0 box-border overflow-hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <SceneRenderer
                  visual={scene.visual}
                  progress={progress}
                  playing={playing}
                  beatIndex={beatIndex}
                  onQuizResolved={() => {
                    setQuizGate(false);
                    window.setTimeout(() => {
                      if (index < scenes.length - 1) goTo(index + 1);
                      else setPlaying(false);
                    }, 900);
                  }}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {!isQuiz ? (
            <div className="mt-1.5 flex min-h-[2.25rem] shrink-0 items-end justify-center sm:mt-2 sm:min-h-[2.5rem]">
              <p className="line-clamp-2 max-w-[94%] rounded-lg bg-black/55 px-3 py-1.5 text-center text-xs leading-snug text-white sm:text-sm">
                {subtitleLines(scene.narration, progress)}
              </p>
            </div>
          ) : (
            <div className="mt-1 h-2 shrink-0" aria-hidden />
          )}
        </div>
      </div>

      <div
        className={cn(
          "space-y-2 border-t border-border bg-surface px-3 py-3 sm:px-4",
          fullscreen && "shrink-0",
        )}
      >
        <div
          ref={seekRef}
          className="relative h-2 cursor-pointer rounded-full bg-slate-100"
          onClick={(e) => seekOverall(e.clientX)}
          role="slider"
          aria-valuenow={Math.round(overallProgress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Lesson timeline"
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-sky-500"
            style={{ width: `${Math.round(overallProgress * 100)}%` }}
          />
          {sceneStarts.map((start, i) => (
            <button
              key={i}
              type="button"
              className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-white bg-slate-400 hover:bg-sky-600"
              style={{
                left: `${totalDuration ? (start / totalDuration) * 100 : 0}%`,
              }}
              aria-label={`Scene ${i + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                goTo(i);
              }}
            />
          ))}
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
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={replayScene}
              aria-label="Replay scene"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center gap-1">
            {isLast && plan.answerChecked ? (
              <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 sm:inline-flex">
                <CheckCircle2 className="h-3 w-3" aria-hidden />
                Checked
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-border px-2 py-1 text-slate-600 hover:bg-background"
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={cycleSpeed}
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-background"
              aria-label="Playback speed"
            >
              {speed}×
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="rounded-lg border border-border px-2 py-1 text-slate-600 hover:bg-background"
              aria-label={fullscreen ? "Exit full screen" : "Full screen"}
            >
              {fullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
