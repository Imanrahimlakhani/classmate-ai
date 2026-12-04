"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { VisualIcon } from "@/components/visual/icons";

type ProcessFlowVisual =
  | Extract<SceneVisual, { type: "processFlow" }>
  | Extract<SceneVisual, { type: "diagram" }>;

export function ProcessFlowScene({
  visual,
  progress,
}: {
  visual: ProcessFlowVisual;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const nodeCount = visual.nodes.length;
  const visibleNodes = Math.max(1, Math.ceil(progress * nodeCount));
  const edgeProgress = Math.min(1, Math.max(0, (progress - 0.2) / 0.8));

  return (
    <SceneFrame className="relative !block p-2 sm:p-3">
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        {visual.edges.map((edge, i) => {
          const from = visual.nodes.find((n) => n.id === edge.from);
          const to = visual.nodes.find((n) => n.id === edge.to);
          if (!from || !to) return null;
          const fromIdx = visual.nodes.findIndex((n) => n.id === edge.from);
          const toIdx = visual.nodes.findIndex((n) => n.id === edge.to);
          const edgeStart =
            Math.max(fromIdx, toIdx) / Math.max(nodeCount, 1);
          const show = edgeProgress >= edgeStart - 0.05;
          const x1 = `${from.x}%`;
          const y1 = `${from.y}%`;
          const x2 = `${to.x}%`;
          const y2 = `${to.y}%`;
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;

          return (
            <g key={`${edge.from}-${edge.to}-${i}`}>
              <motion.line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#94a3b8"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{
                  pathLength: show ? 1 : 0,
                  opacity: show ? 1 : 0,
                }}
                transition={{ duration: 0.55 }}
              />
              {edge.label && show ? (
                <text
                  x={`${midX}%`}
                  y={`${midY - 2}%`}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px]"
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
        return (
          <motion.div
            key={node.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
            style={{ left: `${node.x}%`, top: `${node.y}%` }}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={show ? { scale: 1, opacity: 1 } : { scale: 0.5, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            <div className="rounded-2xl border border-sky-100 bg-white p-2 shadow-md">
              <VisualIcon id={node.icon} className="h-10 w-10 sm:h-12 sm:w-12" />
            </div>
            <span className="max-w-[88px] truncate rounded-full bg-white/95 px-2 py-0.5 text-center text-[10px] font-medium text-slate-700 shadow-sm">
              {node.label}
            </span>
          </motion.div>
        );
      })}

      {"caption" in visual && visual.caption ? (
        <p className="absolute bottom-2 left-1/2 w-[90%] max-w-md -translate-x-1/2 truncate text-center text-xs text-slate-600">
          {visual.caption}
        </p>
      ) : null}
    </SceneFrame>
  );
}