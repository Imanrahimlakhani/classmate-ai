"use client";

import { useMemo } from "react";
import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 6;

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
  const revealed =
    beatIndex !== undefined
      ? Math.min(rows.length, Math.max(1, beatIndex + 1))
      : Math.min(
          rows.length,
          Math.max(1, Math.ceil(Math.max(progress, 0.001) * rows.length)),
        );
  const currentIdx = revealed - 1;

  // Paginate when too many rows to fit; later "pages" reuse the same table data
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page =
    rows.length > PAGE_SIZE
      ? Math.min(pageCount - 1, Math.floor((revealed - 1) / PAGE_SIZE))
      : 0;
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const pageOffset = page * PAGE_SIZE;

  const density = useMemo(() => {
    const n = Math.min(PAGE_SIZE, pageRows.length || rows.length);
    if (n <= 5) return { py: "py-2.5 sm:py-3", text: "text-[clamp(0.85rem,1.6vw,1.05rem)]" };
    if (n <= 7) return { py: "py-1.5 sm:py-2", text: "text-[clamp(0.75rem,1.4vw,0.95rem)]" };
    return { py: "py-1 sm:py-1.5", text: "text-[clamp(0.7rem,1.2vw,0.85rem)]" };
  }, [pageRows.length, rows.length]);

  return (
    <SceneFrame className="!px-[4%] !py-[3%]">
      <div className="flex h-full w-full max-w-3xl flex-col justify-center">
        {heading ? (
          <p className="mb-2 shrink-0 text-center text-[clamp(0.95rem,2vw,1.2rem)] font-semibold text-slate-800">
            {heading}
          </p>
        ) : null}
        <div className="flex min-h-0 w-full flex-1 flex-col justify-center overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-md">
          <ul className="divide-y divide-slate-100">
            {pageRows.map((row, localI) => {
              const i = pageOffset + localI;
              if (i >= revealed) return null;
              const isCurrent = i === currentIdx;
              const isFinal = Boolean(row.emphasize) || i === rows.length - 1;
              return (
                <motion.li
                  key={`${row.label}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className={cn(
                    "flex items-center justify-between gap-3 px-3 sm:px-5",
                    density.py,
                    density.text,
                    isCurrent && "bg-sky-50 ring-2 ring-inset ring-sky-300",
                    isFinal && !isCurrent && "bg-sky-50/60",
                  )}
                >
                  <span
                    className={cn(
                      "min-w-0 break-words text-slate-700",
                      (isFinal || isCurrent) && "font-semibold text-slate-900",
                    )}
                  >
                    {row.label}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-[family-name:var(--font-mono)] font-bold tabular-nums text-[#0284c7]",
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
        {pageCount > 1 ? (
          <p className="mt-1.5 shrink-0 text-center text-xs text-slate-500">
            {page + 1} / {pageCount}
          </p>
        ) : null}
      </div>
    </SceneFrame>
  );
}
