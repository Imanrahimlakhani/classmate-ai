"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

const DEFAULT_COLORS = ["#0284c7", "#f43f5e", "#38bdf8", "#fb7185"];

export function SplitBarScene({
  visual,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "splitBar" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const grow = Math.min(1, Math.max(0.15, progress));
  const totalFlex = visual.parts.reduce(
    (sum, p) => sum + (parseFloat(p.value.replace(/[^\d.]/g, "")) || 1),
    0,
  );

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] flex-col items-center justify-center gap-4 overflow-hidden px-4">
      <p className="text-sm font-semibold text-slate-600">
        Ratio{" "}
        <span className="font-[family-name:var(--font-mono)] text-[#0284c7]">
          {visual.ratio}
        </span>
      </p>
      <motion.div
        className="flex h-12 w-full max-w-lg overflow-hidden rounded-2xl shadow-inner"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: grow }}
        style={{ transformOrigin: "left center" }}
      >
        {visual.parts.map((part, i) => {
          const num = parseFloat(part.value.replace(/[^\d.]/g, "")) || 1;
          const flex = num / totalFlex;
          const color = part.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          const partProgress = Math.min(
            1,
            Math.max(0, progress * visual.parts.length - i),
          );
          return (
            <motion.div
              key={`${part.label}-${i}`}
              className="flex flex-col items-center justify-center px-1 text-white"
              style={{
                flex: flex,
                backgroundColor: color,
                opacity: 0.35 + partProgress * 0.65,
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.35 + partProgress * 0.65 }}
            >
              <span className="truncate text-[10px] sm:text-xs font-semibold">
                {part.label}
              </span>
              <span className="font-[family-name:var(--font-mono)] text-xs sm:text-sm tabular-nums">
                {part.value}
              </span>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}