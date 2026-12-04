"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

const DEFAULT_COLORS = ["#0284c7", "#f43f5e", "#38bdf8", "#fb7185"];

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function slicePath(
  cx: number,
  cy: number,
  r: number,
  start: number,
  end: number,
) {
  const s = polar(cx, cy, r, start);
  const e = polar(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y} Z`;
}

export function PieSplitScene({
  visual,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "pieSplit" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const total = visual.parts.reduce((s, p) => s + p.value, 0) || 1;
  let angle = 0;
  const slices = visual.parts.map((part, i) => {
    const sweep = (part.value / total) * 360;
    const start = angle;
    angle += sweep;
    return { part, start, end: angle, i };
  });

  const revealed = Math.min(
    slices.length,
    Math.max(1, Math.ceil(progress * slices.length) || 1),
  );

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] items-center justify-center gap-6 overflow-hidden px-3">
      <svg viewBox="0 0 200 200" className="h-40 w-40 shrink-0 sm:h-48 sm:w-48">
        {slices.slice(0, revealed).map(({ part, start, end, i }) => {
          const color =
            part.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          const mid = (start + end) / 2;
          const labelPos = polar(100, 100, 62, mid);
          return (
            <g key={`${part.label}-${i}`}>
              <motion.path
                d={slicePath(100, 100, 88, start, end)}
                fill={color}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{ transformOrigin: "100px 100px" }}
                transition={{ duration: 0.35 }}
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-white text-[9px] font-semibold"
              >
                {part.display}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="min-w-0 space-y-2 text-xs sm:text-sm">
        {visual.parts.map((part, i) => {
          const color =
            part.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          const visible = i < revealed;
          return (
            <motion.li
              key={`leg-${part.label}`}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: visible ? 1 : 0.3, x: 0 }}
              className="flex items-center gap-2"
            >
              <span
                className="h-3 w-3 shrink-0 rounded-sm"
                style={{ backgroundColor: color }}
              />
              <span className="truncate text-slate-700">{part.label}</span>
              <span className="ml-auto font-[family-name:var(--font-mono)] tabular-nums text-slate-900">
                {part.display}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}