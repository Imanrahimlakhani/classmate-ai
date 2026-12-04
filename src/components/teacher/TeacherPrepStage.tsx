"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import { TeacherMascot } from "@/components/teacher/TeacherMascot";
import { Button } from "@/components/ui/Button";
import {
  funFacts,
  mapStatusToPhase,
  prepLines,
  sceneIconEmoji,
  type PrepPhase,
} from "@/lib/teacher/prepCopy";
import { cn } from "@/lib/utils";

export type StoryboardScene = {
  title: string;
  type: string;
  voiced?: boolean;
};

export function TeacherPrepStage({
  variant = "full",
  status,
  phase: phaseProp,
  progressPct = 0,
  progressLabel,
  language = "en",
  subject = "General",
  questionPreview,
  sneakPeek,
  scenes = [],
  readySceneCount,
  slow = false,
  error = null,
  onRetry,
  retrying = false,
  onOpenNotes,
  scanImageUrl,
  className,
}: {
  variant?: "full" | "compact" | "scan";
  status?: string;
  phase?: PrepPhase;
  progressPct?: number | null;
  progressLabel?: string | null;
  language?: "en" | "ur";
  subject?: string;
  questionPreview?: string;
  sneakPeek?: string | null;
  scenes?: StoryboardScene[];
  readySceneCount?: number | null;
  slow?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  onOpenNotes?: () => void;
  scanImageUrl?: string | null;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const phase =
    phaseProp ||
    (status ? mapStatusToPhase(status) : "understanding");
  const pct = Math.max(
    0,
    Math.min(100, Math.round(progressPct ?? (phase === "ready" ? 100 : 8))),
  );
  const lines = prepLines(phase, language);
  const [lineIdx, setLineIdx] = useState(0);
  const [factIdx, setFactIdx] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const [warmAnswer, setWarmAnswer] = useState<string | null>(null);
  const [dismissWarm, setDismissWarm] = useState(false);
  const facts = useMemo(() => funFacts(subject, language), [subject, language]);

  useEffect(() => {
    setLineIdx(0);
  }, [phase]);

  useEffect(() => {
    if (reduce || lines.length < 2) return;
    const t = window.setInterval(
      () => setLineIdx((i) => (i + 1) % lines.length),
      3200,
    );
    return () => clearInterval(t);
  }, [lines, reduce]);

  useEffect(() => {
    if (reduce || facts.length < 2) return;
    const t = window.setInterval(
      () => setFactIdx((i) => (i + 1) % facts.length),
      5000,
    );
    return () => clearInterval(t);
  }, [facts, reduce]);

  useEffect(() => {
    if (!soundOn || reduce || typeof window === "undefined") return;
    try {
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = phase === "ready" ? 660 : 420;
      g.gain.value = 0.03;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.08);
      window.setTimeout(() => void ctx.close(), 200);
    } catch {
      // ignore audio failures
    }
  }, [phase, soundOn, reduce]);

  const boardText = useMemo(() => {
    if (phase === "failed") return language === "ur" ? "معذرت…" : "Sorry…";
    if (phase === "ready") return language === "ur" ? "تیار!" : "Ready!";
    if (phase === "verifying" && sneakPeek) return sneakPeek.slice(0, 48);
    if (phase === "understanding" || phase === "scanning") {
      return (questionPreview || "").slice(0, 56) || (language === "ur" ? "سوال…" : "Reading…");
    }
    if (phase === "planning") return language === "ur" ? "مناظر…" : "Scenes…";
    if (phase === "voicing") return language === "ur" ? "آواز…" : "Voice…";
    return progressLabel?.slice(0, 40) || "…";
  }, [phase, sneakPeek, questionPreview, language, progressLabel]);

  const warmUp = useMemo(() => {
    if (/account|partner/i.test(subject)) {
      return {
        q: language === "ur" ? "ڈیبٹ بائیں طرف ہوتا ہے؟" : "Debits go on the left side?",
        yes: true,
      };
    }
    if (/math|algebra|equation/i.test(subject)) {
      return {
        q: language === "ur" ? "مساوات میں دونوں طرف برابر رہتے ہیں؟" : "Both sides of an equation stay equal?",
        yes: true,
      };
    }
    return {
      q: language === "ur" ? "پودے آکسیجن بناتے ہیں؟" : "Plants release oxygen?",
      yes: true,
    };
  }, [subject, language]);

  const isCompact = variant === "compact";
  const isScan = variant === "scan";
  const playful =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-stage") === "school";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-border",
        isCompact ? "p-4" : "p-5 sm:p-6",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-label={lines[0]}
      data-prep-phase={phase}
    >
      {/* Soft animated gradient + doodles */}
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          background:
            phase === "failed"
              ? "radial-gradient(circle at 30% 20%, #fee2e2, transparent 50%), linear-gradient(160deg, #fff7ed, #f8fafc)"
              : "radial-gradient(circle at 20% 15%, color-mix(in srgb, var(--primary) 18%, transparent), transparent 45%), radial-gradient(circle at 85% 10%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 40%), linear-gradient(160deg, #f8fafc, #eef2ff)",
        }}
      />
      {!reduce && !isCompact ? (
        <FloatingDoodles subject={subject} playful={playful} />
      ) : null}

      <div className="relative z-[1] flex flex-col gap-4">
        <div
          className={cn(
            "flex gap-4",
            isCompact ? "items-center" : "flex-col sm:flex-row sm:items-end",
          )}
        >
          <div className="flex flex-col items-center gap-2">
            <TeacherMascot
              phase={phase}
              size={isCompact ? 72 : isScan ? 96 : 128}
            />
            {!isCompact ? (
              <p className="text-xs font-medium text-foreground-muted">
                ClassMate AI
              </p>
            ) : null}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            {/* Chalkboard */}
            <div
              className={cn(
                "relative overflow-hidden rounded-2xl border-4 border-[#3f2a1d] bg-[#1a3a2a] text-[#e8f5e9] shadow-inner",
                isCompact ? "min-h-[4.5rem] p-3" : "min-h-[7.5rem] p-4",
              )}
            >
              <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
              {isScan && scanImageUrl ? (
                <div className="relative mx-auto h-24 w-full max-w-[12rem] overflow-hidden rounded-lg bg-black/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={scanImageUrl}
                    alt=""
                    className="h-full w-full object-cover opacity-80"
                  />
                  {!reduce ? (
                    <motion.div
                      className="absolute inset-x-0 h-1 bg-sky-300/80 shadow-[0_0_12px_#7dd3fc]"
                      animate={{ top: ["0%", "100%", "0%"] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
                    />
                  ) : null}
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.p
                    key={boardText}
                    initial={reduce === false ? { opacity: 0, y: 6 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={cn(
                      "relative font-[family-name:var(--font-hand)] leading-snug",
                      isCompact ? "text-sm" : "text-base sm:text-lg",
                    )}
                  >
                    {boardText}
                    {phase === "verifying" && sneakPeek ? (
                      <span className="ml-2 inline-flex items-center rounded-full bg-emerald-500/90 px-2 py-0.5 text-xs font-bold text-white">
                        ✓
                      </span>
                    ) : null}
                  </motion.p>
                </AnimatePresence>
              )}

              {phase === "planning" && scenes.length > 0 && !isCompact ? (
                <div className="relative mt-3 flex flex-wrap gap-1.5">
                  {scenes.slice(0, 6).map((s, i) => (
                    <motion.span
                      key={`${s.title}-${i}`}
                      initial={reduce === false ? { scale: 0, opacity: 0 } : false}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: i * 0.08 }}
                      className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px]"
                    >
                      {sceneIconEmoji(s.type)}
                    </motion.span>
                  ))}
                </div>
              ) : null}

              {phase === "ready" && !reduce ? (
                <motion.div
                  className="pointer-events-none absolute inset-0"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 0 }}
                  transition={{ delay: 1.2, duration: 0.6 }}
                >
                  {Array.from({ length: 18 }).map((_, i) => (
                    <motion.span
                      key={i}
                      className="absolute text-sm"
                      style={{ left: `${8 + (i * 5) % 84}%`, top: "10%" }}
                      initial={{ y: 0, opacity: 1 }}
                      animate={{ y: 80, opacity: 0, rotate: 180 }}
                      transition={{ duration: 1.1, delay: i * 0.03 }}
                    >
                      {["🎉", "✨", "🎊", "★"][i % 4]}
                    </motion.span>
                  ))}
                </motion.div>
              ) : null}
            </div>

            <AnimatePresence mode="wait">
              <motion.p
                key={`${phase}-${lineIdx}`}
                initial={reduce === false ? { opacity: 0, y: 4 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={cn(
                  "font-medium text-foreground",
                  isCompact ? "text-sm" : "text-base",
                )}
              >
                {lines[lineIdx % lines.length]}
              </motion.p>
            </AnimatePresence>

            {/* Pencil / rocket progress */}
            <div className="space-y-1">
              <div className="relative h-3 overflow-hidden rounded-full bg-white/70 border border-border">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-400 to-violet-500"
                  animate={{ width: `${Math.max(6, pct)}%` }}
                  transition={{ type: "spring", stiffness: 80, damping: 18 }}
                />
                <span
                  className="absolute top-1/2 -translate-y-1/2 text-sm"
                  style={{ left: `calc(${Math.max(6, pct)}% - 0.6rem)` }}
                  aria-hidden
                >
                  {playful && !isCompact ? "🚀" : "✏️"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-foreground-muted">
                <span>
                  {progressLabel ||
                    (readySceneCount != null && scenes.length
                      ? `Scene ${readySceneCount} of ${scenes.length}`
                      : phase)}
                </span>
                <span className="font-semibold tabular-nums text-sky-700">
                  {pct}%
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="absolute right-3 top-3 rounded-lg border border-border bg-white/80 p-1.5 text-slate-500 hover:bg-white"
            aria-label={soundOn ? "Mute sounds" : "Enable soft sounds"}
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Storyboard sneak peeks */}
        {!isCompact && scenes.length > 0 && phase !== "failed" ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
              {language === "ur" ? "آنے والے مناظر" : "Coming up"}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {scenes.map((s, i) => {
                const done =
                  s.voiced ||
                  (typeof readySceneCount === "number" && i < readySceneCount);
                return (
                  <motion.div
                    key={`${s.title}-${i}`}
                    initial={reduce === false ? { rotateY: -70, opacity: 0 } : false}
                    animate={{ rotateY: 0, opacity: 1 }}
                    transition={{ delay: Math.min(i * 0.06, 0.5) }}
                    className={cn(
                      "min-w-[7.5rem] max-w-[8.5rem] rounded-xl border bg-white/90 px-2.5 py-2 shadow-sm",
                      done
                        ? "border-emerald-300"
                        : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-base">{sceneIconEmoji(s.type)}</span>
                      {done ? (
                        <span className="text-[10px] font-bold text-emerald-600">✓</span>
                      ) : (
                        <span className="text-[10px] text-slate-400">{i + 1}</span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-snug text-slate-700">
                      {s.title || s.type}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : null}

        {sneakPeek && phase !== "failed" && !isCompact ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <span className="font-semibold">
              {language === "ur" ? "جھلک: " : "Sneak peek: "}
            </span>
            {sneakPeek}
            <span className="ml-1 font-bold">✓</span>
          </div>
        ) : null}

        {/* Warm-up / fun facts */}
        {!isCompact && phase !== "failed" && phase !== "ready" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {!dismissWarm ? (
              <div className="rounded-2xl border border-border bg-white/85 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                    {language === "ur" ? "تیز وارم اپ" : "Quick warm-up"}
                  </p>
                  <button
                    type="button"
                    className="text-[10px] text-slate-400 hover:text-slate-600"
                    onClick={() => setDismissWarm(true)}
                  >
                    Skip
                  </button>
                </div>
                <p className="text-sm text-foreground">{warmUp.q}</p>
                <div className="mt-2 flex gap-2">
                  {["Yes", "No"].map((opt) => {
                    const isYes = opt === "Yes";
                    const picked = warmAnswer === opt;
                    const correct = isYes === warmUp.yes;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(warmAnswer)}
                        onClick={() => setWarmAnswer(opt)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-sm font-medium",
                          !warmAnswer && "hover:border-sky-400 hover:bg-sky-50",
                          picked && correct && "border-emerald-500 bg-emerald-50 text-emerald-800",
                          picked && !correct && "border-rose-400 bg-rose-50 text-rose-800",
                          warmAnswer && !picked && correct && "border-emerald-400 text-emerald-700",
                        )}
                      >
                        {language === "ur" ? (isYes ? "ہاں" : "نہیں") : opt}
                      </button>
                    );
                  })}
                </div>
                {warmAnswer ? (
                  <p className="mt-2 text-xs text-emerald-700">
                    {((warmAnswer === "Yes") === warmUp.yes)
                      ? language === "ur"
                        ? "شاباش! +5 XP 🪙"
                        : "Nice! +5 XP 🪙"
                      : language === "ur"
                        ? "کوئی بات نہیں — سبق میں صاف ہوگا۔"
                        : "No worries — the lesson will make it clear."}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-white/85 p-3 sm:col-span-1" />
            )}
            <div className="rounded-2xl border border-border bg-white/85 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                {language === "ur" ? "کیا آپ جانتے ہیں؟" : "Did you know?"}
              </p>
              <AnimatePresence mode="wait">
                <motion.p
                  key={factIdx}
                  initial={reduce === false ? { x: 16, opacity: 0 } : false}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: -16, opacity: 0 }}
                  className="text-sm text-foreground"
                >
                  {facts[factIdx % facts.length]}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        ) : null}

        {slow && phase !== "failed" && phase !== "ready" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {language === "ur"
              ? "تقریباً ہو گیا — آپ کے لیے اور واضح بنا رہی ہوں۔"
              : "Almost there — making it extra clear for you."}
            {onOpenNotes ? (
              <button
                type="button"
                className="ml-2 font-semibold text-sky-700 underline"
                onClick={onOpenNotes}
              >
                {language === "ur"
                  ? "لکھے نوٹس پڑھیں"
                  : "Read the written notes while you wait"}
              </button>
            ) : null}
          </div>
        ) : null}

        {phase === "failed" ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-rose-700">
              {error ||
                (language === "ur"
                  ? "کریڈٹس واپس کر دیے گئے۔"
                  : "Credits refunded.")}
            </p>
            {onRetry ? (
              <Button type="button" size="sm" loading={retrying} onClick={onRetry}>
                {language === "ur" ? "دوبارہ (مفت)" : "Retry (free)"}
              </Button>
            ) : null}
          </div>
        ) : null}

        {phase === "ready" && !isCompact ? (
          <p className="text-center text-sm font-semibold text-emerald-700">
            {language === "ur" ? "+10 XP — سبق شروع!" : "+10 XP — lesson unlocked!"}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function FloatingDoodles({
  subject,
  playful,
}: {
  subject: string;
  playful: boolean;
}) {
  const glyphs = /account|partner/i.test(subject)
    ? ["₹", "Dr", "Cr", "🪙"]
    : /photo|bio|chloro/i.test(subject)
      ? ["🌿", "☀", "O₂", "H₂O"]
      : playful
        ? ["x", "+", "=", "△", "★"]
        : ["∑", "π", "=", "f(x)"];
  return (
    <>
      {glyphs.map((g, i) => (
        <motion.span
          key={`${g}-${i}`}
          className="pointer-events-none absolute text-lg text-slate-400/40"
          style={{
            left: `${10 + ((i * 17) % 80)}%`,
            top: `${12 + ((i * 23) % 70)}%`,
          }}
          animate={{ y: [0, -10, 0], rotate: [0, 8, 0] }}
          transition={{
            duration: 6 + i,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.4,
          }}
        >
          {g}
        </motion.span>
      ))}
    </>
  );
}
