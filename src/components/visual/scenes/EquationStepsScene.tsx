"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { KatexLine } from "@/components/visual/KatexLine";

type EquationStepsVisual =
  | Extract<SceneVisual, { type: "equationSteps" }>
  | Extract<SceneVisual, { type: "equation_steps" }>;

function revealedCount(total: number, progress: number) {
  return Math.min(total, Math.max(1, Math.ceil(progress * total) || 1));
}

export function EquationStepsScene({
  visual,
  playing: _playing,
  progress,
  beatIndex,
}: {
  visual: EquationStepsVisual;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const steps = visual.steps;
  const revealed =
    beatIndex !== undefined
      ? Math.min(steps.length, beatIndex + 1)
      : revealedCount(steps.length, progress);
  const windowStart = Math.max(0, revealed - 4);
  const visible = steps.slice(windowStart, revealed);
  const active = steps[revealed - 1];
  const op = active?.op;

  return (
    <div className="relative flex aspect-video w-full max-h-[min(56vh,480px)] flex-col items-center justify-center gap-2 overflow-hidden px-2 py-3">
      <AnimatePresence mode="popLayout">
        {visible.map((step, i) => {
          const globalIndex = windowStart + i;
          const isLatest = globalIndex === revealed - 1;
          return (
            <motion.div
              key={`${step.latex}-${globalIndex}`}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="relative w-full max-w-2xl text-center"
            >
              <div
                className={
                  isLatest
                    ? "rounded-2xl border border-sky-200 bg-sky-50/90 px-3 py-2 shadow-sm"
                    : "px-2 opacity-75"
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
                  className="!text-lg sm:!text-xl font-[family-name:var(--font-mono)] tabular-nums leading-snug"
                />
              </div>
              {isLatest && op ? (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-1.5 text-xs sm:text-sm font-medium text-[#f43f5e]"
                >
                  {op.kind === "move"
                    ? `Move ${op.term}`
                    : `${op.kind} ${op.term}`.replace(/^\w/, (c) =>
                        c.toUpperCase(),
                      )}
                </motion.p>
              ) : null}
              {isLatest && op?.kind === "move" ? (
                <svg
                  className="pointer-events-none absolute right-0 top-0 hidden h-9 w-12 text-[#f43f5e] sm:block"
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
                    transition={{ duration: 0.6 }}
                  />
                </svg>
              ) : null}
              {isLatest && step.note ? (
                <p className="mt-1 truncate text-[11px] text-slate-500">
                  {step.note}
                </p>
              ) : null}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}