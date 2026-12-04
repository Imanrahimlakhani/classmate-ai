"use client";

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
  const tiltArr = visual.tilt;
  const tiltIdx =
    beatIndex !== undefined
      ? Math.min(tiltArr.length - 1, Math.max(0, beatIndex))
      : tiltArr.length
        ? Math.min(
            tiltArr.length - 1,
            Math.floor(progress * tiltArr.length),
          )
        : 0;
  const tilt = tiltArr[tiltIdx] ?? 0;
  const rotate = tilt * 14;

  const leftShow = Math.ceil(progress * visual.left.length) || 1;
  const rightShow = Math.ceil(progress * visual.right.length) || 1;

  return (
    <div className="relative flex aspect-video w-full max-h-[min(56vh,480px)] items-center justify-center overflow-hidden">
      <motion.svg
        viewBox="0 0 400 220"
        className="h-full w-full max-w-xl"
        animate={{ rotate }}
        transition={{ type: "spring", stiffness: 120, damping: 14 }}
        style={{ transformOrigin: "200px 100px" }}
        aria-hidden
      >
        <rect x="188" y="100" width="24" height="90" rx="4" fill="#94a3b8" />
        <polygon points="200,28 220,100 180,100" fill="#64748b" />
        <line
          x1="60"
          y1="100"
          x2="340"
          y2="100"
          stroke="#475569"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <line x1="80" y1="100" x2="80" y2="135" stroke="#64748b" strokeWidth="3" />
        <line x1="320" y1="100" x2="320" y2="135" stroke="#64748b" strokeWidth="3" />
        <ellipse cx="80" cy="138" rx="52" ry="8" fill="#e2e8f0" />
        <ellipse cx="320" cy="138" rx="52" ry="8" fill="#e2e8f0" />
      </motion.svg>

      <div className="pointer-events-none absolute inset-0 flex items-start justify-between px-[8%] pt-[18%] sm:px-[12%]">
        <motion.div
          className="flex max-w-[42%] flex-col items-center gap-1"
          animate={{ y: tilt < 0 ? 6 : tilt > 0 ? -4 : 0 }}
        >
          {visual.left.slice(0, leftShow).map((latex, i) => (
            <motion.div
              key={`l-${i}-${latex}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-sky-200 bg-sky-50/95 px-2 py-1 shadow-sm"
            >
              <KatexLine
                latex={latex}
                display={false}
                className="!text-sm sm:!text-base text-[#0284c7]"
              />
            </motion.div>
          ))}
          <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-600">
            Left
          </span>
        </motion.div>

        <motion.div
          className="flex max-w-[42%] flex-col items-center gap-1"
          animate={{ y: tilt > 0 ? 6 : tilt < 0 ? -4 : 0 }}
        >
          {visual.right.slice(0, rightShow).map((latex, i) => (
            <motion.div
              key={`r-${i}-${latex}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-rose-200 bg-rose-50/95 px-2 py-1 shadow-sm"
            >
              <KatexLine
                latex={latex}
                display={false}
                className="!text-sm sm:!text-base text-[#f43f5e]"
              />
            </motion.div>
          ))}
          <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">
            Right
          </span>
        </motion.div>
      </div>
    </div>
  );
}