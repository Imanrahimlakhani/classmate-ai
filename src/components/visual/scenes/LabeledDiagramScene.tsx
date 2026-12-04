"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { VisualIcon } from "@/components/visual/icons";

export function LabeledDiagramScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "labeledDiagram" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const labelCount = visual.labels.length;
  const shown =
    beatIndex !== undefined
      ? Math.min(labelCount, beatIndex + 1)
      : Math.min(
          labelCount,
          Math.max(0, Math.ceil(progress * (labelCount + 1)) - 1),
        );

  return (
    <SceneFrame className="relative !block p-2 sm:p-3">
      <motion.div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 16 }}
      >
        <div className="rounded-3xl border border-sky-100 bg-white/80 p-4 shadow-lg">
          <VisualIcon
            id={visual.illustration}
            className="h-24 w-24 sm:h-32 sm:w-32"
          />
        </div>
      </motion.div>

      {visual.labels.map((label, i) => {
        const visible = i < shown;
        return (
          <motion.div
            key={`${label.text}-${i}`}
            className="absolute max-w-[38%] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${label.x}%`, top: `${label.y}%` }}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={
              visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }
            }
            transition={{ duration: 0.3, delay: i * 0.06 }}
          >
            <span className="inline-block rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-800 shadow-sm sm:text-xs">
              {label.text}
            </span>
            <span
              className="absolute left-1/2 top-full mt-0.5 h-3 w-px -translate-x-1/2 bg-sky-300"
              aria-hidden
            />
          </motion.div>
        );
      })}
    </SceneFrame>
  );
}