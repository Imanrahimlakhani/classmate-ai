"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { KatexLine } from "@/components/visual/KatexLine";

export function EquationStepsScene({
  visual,
  playing,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "equation_steps" }>;
  playing: boolean;
  progress: number;
}) {
  const steps = visual.steps;
  const revealed = Math.min(
    steps.length,
    Math.max(1, Math.ceil(progress * steps.length) || 1),
  );
  const [shown, setShown] = useState(1);

  useEffect(() => {
    setShown(revealed);
  }, [revealed]);

  useEffect(() => {
    if (!playing) return;
    if (shown >= steps.length) return;
    const id = window.setTimeout(
      () => setShown((s) => Math.min(steps.length, s + 1)),
      1600,
    );
    return () => window.clearTimeout(id);
  }, [playing, shown, steps.length]);

  const active = steps[Math.min(shown, steps.length) - 1];
  const op = active?.op;

  return (
    <div className="flex flex-col items-center justify-start gap-3 sm:gap-4 py-1 w-full">
      <AnimatePresence mode="popLayout">
        {steps.slice(0, shown).map((step, i) => {
          const isLatest = i === shown - 1;
          return (
            <motion.div
              key={`${step.latex}-${i}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="relative w-full max-w-xl text-center px-1"
            >
              <div
                className={
                  isLatest
                    ? "rounded-2xl bg-sky-50/90 border border-sky-100 px-3 py-2"
                    : "px-1"
                }
              >
                <KatexLine
                  latex={step.latex}
                  highlight={
                    isLatest
                      ? step.op?.highlight ||
                        (step.op?.term ? [step.op.term] : [])
                      : []
                  }
                  className="!text-xl sm:!text-2xl leading-normal"
                />
              </div>
              {isLatest && op ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-2 text-sm text-rose-500 font-medium"
                >
                  {op.kind === "move"
                    ? `Move ${op.term}`
                    : `${op.kind} ${op.term}`.replace(/^\w/, (c) =>
                        c.toUpperCase(),
                      )}
                  {op.kind === "subtract" || op.kind === "add" ? (
                    <span className="block text-rose-400 mt-1">
                      {op.kind === "subtract" ? "−" : "+"}
                      {op.term}
                      {"  "}
                      {op.kind === "subtract" ? "−" : "+"}
                      {op.term}
                    </span>
                  ) : null}
                </motion.div>
              ) : null}
              {isLatest && op?.kind === "move" ? (
                <svg
                  className="pointer-events-none absolute -right-1 top-1 h-10 w-14 text-rose-400 hidden sm:block"
                  viewBox="0 0 64 48"
                  aria-hidden
                >
                  <motion.path
                    d="M8 36 C 24 8, 40 8, 56 28"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7 }}
                  />
                  <motion.polygon
                    points="52,22 60,30 48,34"
                    fill="currentColor"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.45 }}
                  />
                </svg>
              ) : null}
              {step.note ? (
                <p className="mt-1 text-xs text-slate-500">{step.note}</p>
              ) : null}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
