"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { VisualIcon } from "@/components/visual/icons";
import { ICON_KEYS, friendlyIconLabel } from "@/lib/visual/iconLabels";

type ProcessFlowVisual =
  | Extract<SceneVisual, { type: "processFlow" }>
  | Extract<SceneVisual, { type: "diagram" }>;

function displayLabel(raw: string, icon: string): string {
  const t = raw.trim();
  if (!t || ICON_KEYS.has(t.toLowerCase())) {
    return friendlyIconLabel(icon) || "";
  }
  return t;
}

export function ProcessFlowScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: ProcessFlowVisual;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const nodeCount = visual.nodes.length;
  const visibleNodes =
    beatIndex !== undefined
      ? Math.min(nodeCount, Math.max(1, beatIndex + 1))
      : Math.max(1, Math.ceil(Math.max(progress, 0.001) * nodeCount));
  const edgeProgress = Math.min(1, Math.max(0, progress));

  return (
    <SceneFrame fill className="relative !block">
      <div className="relative h-full w-full">
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <marker
              id="flow-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill="#64748b" />
            </marker>
          </defs>
          {visual.edges.map((edge, i) => {
            const from = visual.nodes.find((n) => n.id === edge.from);
            const to = visual.nodes.find((n) => n.id === edge.to);
            if (!from || !to) return null;
            const fromIdx = visual.nodes.findIndex((n) => n.id === edge.from);
            const toIdx = visual.nodes.findIndex((n) => n.id === edge.to);
            const edgeStart =
              Math.max(fromIdx, toIdx) / Math.max(nodeCount, 1);
            const show = edgeProgress >= edgeStart - 0.02 && visibleNodes > fromIdx;
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            return (
              <g key={`${edge.from}-${edge.to}-${i}`}>
                <motion.line
                  x1={`${from.x}%`}
                  y1={`${from.y}%`}
                  x2={`${to.x}%`}
                  y2={`${to.y}%`}
                  stroke="#64748b"
                  strokeWidth="3"
                  strokeLinecap="round"
                  markerEnd="url(#flow-arrow)"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{
                    pathLength: show ? 1 : 0,
                    opacity: show ? 1 : 0,
                  }}
                  transition={{ duration: 0.5 }}
                />
                {edge.label && show ? (
                  <text
                    x={`${midX}%`}
                    y={`${midY - 3}%`}
                    textAnchor="middle"
                    className="fill-slate-600 text-[11px] font-medium"
                  >
                    {edge.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {visual.nodes.map((node, i) => {
          const show = i < visibleNodes;
          const label = displayLabel(node.label, node.icon);
          return (
            <motion.div
              key={node.id}
              className="absolute flex max-w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={show ? { scale: 1, opacity: 1 } : { scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
            >
              <div className="rounded-2xl border-2 border-sky-100 bg-white p-2 shadow-md sm:p-2.5">
                <VisualIcon
                  id={node.icon}
                  className="h-11 w-11 sm:h-14 sm:w-14"
                />
              </div>
              {label ? (
                <span className="line-clamp-2 max-w-[9rem] rounded-xl bg-white/95 px-2 py-1 text-center text-[11px] font-semibold leading-tight text-slate-800 shadow-sm sm:text-xs">
                  {label}
                </span>
              ) : null}
            </motion.div>
          );
        })}

        {"caption" in visual && visual.caption ? (
          <p className="absolute bottom-1 left-1/2 w-[92%] max-w-lg -translate-x-1/2 line-clamp-2 text-center text-xs text-slate-600 sm:text-sm">
            {visual.caption}
          </p>
        ) : null}
      </div>
    </SceneFrame>
  );
}
