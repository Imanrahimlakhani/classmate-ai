"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { KatexLine } from "@/components/visual/KatexLine";

export function BalanceScaleScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "balanceScale" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const tiltArr = visual.tilt?.length ? visual.tilt : [0];
  const tiltIdx =
    beatIndex !== undefined
      ? Math.min(tiltArr.length - 1, Math.max(0, beatIndex))
      : Math.min(
          tiltArr.length - 1,
          Math.floor(Math.max(progress, 0) * tiltArr.length),
        );
  const tilt = tiltArr[tiltIdx] ?? 0;
  const rotate = tilt * 12;

  // Expressions always start visible (t=0); reveal more over time.
  const leftShow = Math.max(
    1,
    Math.min(
      visual.left.length,
      Math.ceil(Math.max(progress, 0.001) * visual.left.length),
    ),
  );
  const rightShow = Math.max(
    1,
    Math.min(
      visual.right.length,
      Math.ceil(Math.max(progress, 0.001) * visual.right.length),
    ),
  );

  const leftExpr = visual.left.slice(0, leftShow).join(" + ");
  const rightExpr = visual.right.slice(0, rightShow).join(" + ");
  const leveled = Math.abs(tilt) < 0.08;

  return (
    <SceneFrame className="relative !px-[4%] !py-[4%]">
      <div className="relative flex h-full w-full max-w-4xl flex-col items-center justify-center">
        <div className="relative w-full" style={{ aspectRatio: "16 / 10" }}>
          {/* Beam + fulcrum */}
          <motion.div
            className="absolute left-1/2 top-[38%] h-1.5 w-[78%] -translate-x-1/2 origin-center rounded-full bg-slate-600"
            animate={{ rotate }}
            transition={{ type: "spring", stiffness: 100, damping: 14 }}
          />
          <div className="absolute left-1/2 top-[38%] h-[28%] w-3 -translate-x-1/2 rounded-b-md bg-slate-400" />
          <div
            className="absolute left-1/2 top-[32%] h-0 w-0 -translate-x-1/2 border-x-[14px] border-b-[22px] border-x-transparent border-b-slate-500"
            aria-hidden
          />

          {/* Left pan */}
          <motion.div
            className="absolute left-[8%] top-[42%] flex w-[34%] flex-col items-center"
            animate={{ y: tilt < 0 ? 18 : tilt > 0 ? -10 : 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 14 }}
          >
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-sky-600">
              LHS
            </div>
            <div className="flex min-h-[4.5rem] w-full flex-col items-center justify-center rounded-2xl border-2 border-sky-300 bg-sky-50 px-2 py-2 shadow-md sm:min-h-[5.5rem]">
              <KatexLine
                latex={leftExpr || visual.left[0] || ""}
                display={false}
                className="!text-[clamp(1.1rem,2.4vw,1.75rem)] text-[#0284c7]"
              />
            </div>
            <svg viewBox="0 0 120 28" className="mt-1 w-full text-slate-300" aria-hidden>
              <ellipse cx="60" cy="10" rx="55" ry="8" fill="currentColor" />
              <path d="M10 10 Q60 28 110 10" fill="none" stroke="#94a3b8" strokeWidth="3" />
            </svg>
          </motion.div>

          {/* Right pan */}
          <motion.div
            className="absolute right-[8%] top-[42%] flex w-[34%] flex-col items-center"
            animate={{ y: tilt > 0 ? 18 : tilt < 0 ? -10 : 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 14 }}
          >
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-rose-500">
              RHS
            </div>
            <div className="flex min-h-[4.5rem] w-full flex-col items-center justify-center rounded-2xl border-2 border-rose-300 bg-rose-50 px-2 py-2 shadow-md sm:min-h-[5.5rem]">
              <KatexLine
                latex={rightExpr || visual.right[0] || ""}
                display={false}
                className="!text-[clamp(1.1rem,2.4vw,1.75rem)] text-[#f43f5e]"
              />
            </div>
            <svg viewBox="0 0 120 28" className="mt-1 w-full text-slate-300" aria-hidden>
              <ellipse cx="60" cy="10" rx="55" ry="8" fill="currentColor" />
              <path d="M10 10 Q60 28 110 10" fill="none" stroke="#94a3b8" strokeWidth="3" />
            </svg>
          </motion.div>
        </div>

        <p
          className={`mt-1 text-center text-sm font-semibold sm:text-base ${
            leveled ? "text-emerald-600" : "text-amber-600"
          }`}
        >
          {leveled ? "Balanced ✓" : "Unbalanced — keep both sides equal"}
        </p>
      </div>
    </SceneFrame>
  );
}
