"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";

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
    <div className="flex h-full items-center justify-center px-4">
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-lg rounded-3xl bg-white/95 p-6 sm:p-8 shadow-lg border border-sky-100"
      >
        <div className="text-4xl text-center mb-3" aria-hidden>
          🧠
        </div>
        <p className="font-[family-name:var(--font-hand)] text-xl sm:text-2xl text-center text-slate-800 mb-5">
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
                  // Force dark text on light pills — quiz card is always white,
                  // but app dark mode would otherwise inherit pale foreground.
                  "rounded-2xl border border-slate-300 bg-white px-4 py-3 text-left text-sm sm:text-base font-medium text-slate-900 transition-colors",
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
              "mt-4 text-center text-sm font-medium",
              correct ? "text-emerald-600" : "text-rose-600",
            )}
          >
            {correct ? "Nice — you got it!" : "Not quite — check the highlighted answer."}
          </p>
        ) : (
          <p className="mt-4 text-center text-xs text-slate-500">
            Tap an answer to continue
          </p>
        )}
      </motion.div>
    </div>
  );
}
