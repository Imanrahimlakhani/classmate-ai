"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

const PAD = 36;
const W = 320;
const H = 200;

export function GraphScene({
  visual,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "graph" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const { points, xLabel, yLabel } = visual;

  const layout = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const rx = maxX - minX || 1;
    const ry = maxY - minY || 1;
    const innerW = W - PAD * 2;
    const innerH = H - PAD * 2;
    const mapped = points.map((p) => ({
      x: PAD + ((p.x - minX) / rx) * innerW,
      y: H - PAD - ((p.y - minY) / ry) * innerH,
    }));
    const d = mapped
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    return { mapped, d };
  }, [points]);

  const drawProgress = Math.min(1, Math.max(0, progress));
  const pointShow = Math.ceil(drawProgress * points.length) || 1;

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] items-center justify-center overflow-hidden px-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full max-w-lg">
        <line
          x1={PAD}
          y1={H - PAD}
          x2={W - PAD}
          y2={H - PAD}
          stroke="#cbd5e1"
          strokeWidth="2"
        />
        <line
          x1={PAD}
          y1={PAD}
          x2={PAD}
          y2={H - PAD}
          stroke="#cbd5e1"
          strokeWidth="2"
        />
        <text
          x={W - PAD}
          y={H - PAD + 16}
          textAnchor="end"
          className="fill-slate-500 text-[11px]"
        >
          {xLabel}
        </text>
        <text
          x={PAD - 6}
          y={PAD}
          textAnchor="end"
          className="fill-slate-500 text-[11px]"
        >
          {yLabel}
        </text>

        <motion.path
          d={layout.d}
          fill="none"
          stroke="#0284c7"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: drawProgress }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />

        {layout.mapped.slice(0, pointShow).map((p, i) => (
          <motion.circle
            key={`pt-${i}`}
            cx={p.x}
            cy={p.y}
            r={4}
            fill="#f43f5e"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: i * 0.05 }}
          />
        ))}
      </svg>
    </div>
  );
}