"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";

export function CalcTableScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "calcTable" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const { rows, heading } = visual;
  const shown =
    beatIndex !== undefined
      ? Math.min(rows.length, Math.max(1, beatIndex + 1))
      : Math.min(
          rows.length,
          Math.max(1, Math.ceil(Math.max(progress, 0.001) * rows.length)),
        );
  const currentIdx = shown - 1;

  return (
    <SceneFrame className="!px-[6%] !py-[5%]">
      <div className="flex h-full w-full max-w-3xl flex-col justify-center">
        {heading ? (
          <p className="scene-label mb-3 text-center font-semibold text-slate-800">
            {heading}
          </p>
        ) : null}
        <div className="w-full overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-md">
          <ul className="divide-y divide-slate-100">
            {rows.slice(0, shown).map((row, i) => {
              const isCurrent = i === currentIdx;
              const isFinal = Boolean(row.emphasize) || i === rows.length - 1;
              return (
                <motion.li
                  key={`${row.label}-${i}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28 }}
                  className={cn(
                    "flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5 sm:py-3",
                    isCurrent && "bg-sky-50 ring-2 ring-inset ring-sky-300",
                    isFinal && !isCurrent && "bg-sky-50/60",
                  )}
                >
                  <span
                    className={cn(
                      "scene-body min-w-0 break-words text-slate-700",
                      (isFinal || isCurrent) && "font-semibold text-slate-900",
                    )}
                  >
                    {row.label}
                  </span>
                  <span
                    className={cn(
                      "scene-number shrink-0 font-[family-name:var(--font-mono)] font-bold tabular-nums text-[#0284c7]",
                      isFinal && "text-[#0369a1]",
                    )}
                  >
                    {row.amount}
                  </span>
                </motion.li>
              );
            })}
          </ul>
        </div>
      </div>
    </SceneFrame>
  );
}
