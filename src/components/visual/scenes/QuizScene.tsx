"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";
import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";

export function QuizScene({
  visual,
  onResolved,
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
    <SceneFrame className="!px-[5%] !py-[4%]">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex h-full w-full max-w-4xl flex-col justify-center"
      >
        <div className="mb-2 text-center text-3xl sm:text-4xl" aria-hidden>
          🧠
        </div>
        <div className="scene-label mb-4 text-center font-semibold text-slate-800 [&_p]:my-0">
          <TeacherMarkdown content={visual.question} />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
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
                  "box-border min-h-[3.25rem] w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-left scene-body font-medium text-slate-900 transition-colors",
                  !picked && "hover:border-sky-500 hover:bg-sky-50",
                  isPick && correct && "border-emerald-500 bg-emerald-50 text-emerald-900",
                  isPick && !correct && "border-rose-400 bg-rose-50 text-rose-900",
                  picked && isAnswer && "border-emerald-500 bg-emerald-50 text-emerald-900",
                  picked && !isPick && !isAnswer && "opacity-50 text-slate-600",
                )}
              >
                <span className="[&_p]:my-0 break-words">
                  <TeacherMarkdown content={option} />
                </span>
              </button>
            );
          })}
        </div>
        {picked ? (
          <p
            className={cn(
              "mt-3 text-center text-sm font-medium sm:text-base",
              correct ? "text-emerald-600" : "text-rose-600",
            )}
          >
            {correct ? "Nice — you got it!" : "Not quite — check the highlighted answer."}
          </p>
        ) : (
          <p className="mt-3 text-center text-xs text-slate-500 sm:text-sm">
            Tap an answer to continue
          </p>
        )}
      </motion.div>
    </SceneFrame>
  );
}
