"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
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
  const grow = Math.min(1, Math.max(0.35, progress || 0.35));
  const totalFlex = visual.parts.reduce(
    (sum, p) => sum + (parseFloat(p.value.replace(/[^\d.]/g, "")) || 1),
    0,
  );

  return (
    <SceneFrame className="flex-col gap-5">
      <p className="scene-label text-center font-semibold text-slate-700">
        {visual.ratio ? (
          <>
            Ratio{" "}
            <span className="scene-number font-[family-name:var(--font-mono)] text-[#0284c7]">
              {visual.ratio}
            </span>
          </>
        ) : (
          "Final shares"
        )}
      </p>
      <div className="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
        {visual.parts.map((part, i) => {
          const color = part.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          const show = progress >= i / Math.max(visual.parts.length, 1) - 0.05;
          return (
            <motion.div
              key={`${part.label}-${i}`}
              initial={{ opacity: 0, y: 12 }}
              animate={show ? { opacity: 1, y: 0 } : { opacity: 0.3, y: 8 }}
              className="flex flex-col items-center justify-center rounded-3xl border-2 px-4 py-6 text-center shadow-md"
              style={{ borderColor: color, backgroundColor: `${color}14` }}
            >
              <p className="scene-label font-semibold text-slate-800">{part.label}</p>
              <p
                className="scene-number mt-2 font-[family-name:var(--font-mono)] font-bold tabular-nums"
                style={{ color }}
              >
                {part.value.replace(/^\d+$/, (n) =>
                  Number(n).toLocaleString("en-US"),
                )}
              </p>
            </motion.div>
          );
        })}
      </div>
      <motion.div
        className="flex h-10 w-full max-w-3xl overflow-hidden rounded-2xl shadow-inner"
        initial={{ scaleX: 0.2 }}
        animate={{ scaleX: grow }}
        style={{ transformOrigin: "left center" }}
      >
        {visual.parts.map((part, i) => {
          const num = parseFloat(part.value.replace(/[^\d.]/g, "")) || 1;
          const color = part.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          return (
            <div
              key={`bar-${part.label}-${i}`}
              className="h-full"
              style={{
                flex: num / totalFlex,
                backgroundColor: color,
              }}
            />
          );
        })}
      </motion.div>
    </SceneFrame>
  );
}
