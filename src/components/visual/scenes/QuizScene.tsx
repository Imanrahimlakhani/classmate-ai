"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";
import { SceneFrame } from "@/components/visual/scenes/SceneFrame";

export function QuizScene({
  visual,
  onResolved,
  progress: _progress = 0,
}: {
  visual: Extract<SceneVisual, { type: "quiz" }>;
  onResolved: (correct: boolean) => void;
  progress?: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const correct =
    picked !== null &&
    picked.trim().toLowerCase() === visual.answer.trim().toLowerCase();

  function choose(option: string) {
    if (picked) return;
    setPicked(option);
    const ok =
      option.trim().toLowerCase() === visual.answer.trim().toLowerCase();
    onResolved(ok);
  }

  return (
    <SceneFrame className="items-stretch justify-start sm:items-center sm:justify-center">
      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="box-border mx-auto w-full max-w-full rounded-2xl border border-sky-100 bg-white p-3 shadow-sm sm:max-w-xl sm:rounded-3xl sm:p-5"
      >
        <div className="mb-2 text-center text-3xl sm:mb-3 sm:text-4xl" aria-hidden>
          🧠
        </div>
        <p className="mb-3 text-center font-[family-name:var(--font-hand)] text-base leading-snug text-slate-800 sm:mb-4 sm:text-xl break-words">
          {visual.question}
        </p>
        <div className="grid gap-2">
          {visual.options.map((option) => {
            const isPick = picked === option;
            const isAnswer =
              option.trim().toLowerCase() === visual.answer.trim().toLowerCase();
            return (
              <button
                key={option}
                type="button"
                onClick={() => choose(option)}
                disabled={Boolean(picked)}
                className={cn(
                  "box-border w-full max-w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-left text-sm font-medium text-slate-900 break-words transition-colors sm:rounded-2xl sm:px-4 sm:py-3 sm:text-base",
                  !picked && "hover:border-sky-500 hover:bg-sky-50",
                  isPick && correct && "border-emerald-500 bg-emerald-50 text-emerald-900",
                  isPick && !correct && "border-rose-400 bg-rose-50 text-rose-900",
                  picked && isAnswer && "border-emerald-500 bg-emerald-50 text-emerald-900",
                  picked && !isPick && !isAnswer && "opacity-50 text-slate-600",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
        {picked ? (
          <p
            className={cn(
              "mt-3 text-center text-sm font-medium sm:mt-4",
              correct ? "text-emerald-600" : "text-rose-600",
            )}
          >
            {correct ? "Nice — you got it!" : "Not quite — check the highlighted answer."}
          </p>
        ) : (
          <p className="mt-3 text-center text-xs text-slate-500 sm:mt-4">
            Tap an answer to continue
          </p>
        )}
      </motion.div>
    </SceneFrame>
  );
}
