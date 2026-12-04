"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { VisualIcon } from "@/components/visual/icons";
import { KatexLine } from "@/components/visual/KatexLine";

export function DiagramScene({
  visual,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "diagram" | "processFlow" }>;
  progress: number;
}) {
  const nodes = "nodes" in visual ? visual.nodes : [];
  const edges = "edges" in visual ? visual.edges : [];
  const caption = "caption" in visual ? visual.caption : undefined;
  const nodeCount = nodes.length;
  const visibleNodes = Math.max(
    1,
    Math.ceil(progress * Math.max(nodeCount, 1)),
  );
  const edgeProgress = Math.min(1, Math.max(0, (progress - 0.25) / 0.75));

  return (
    <div className="relative h-full w-full">
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        {edges.map((edge, i) => {
          const from = nodes.find((n) => n.id === edge.from);
          const to = nodes.find((n) => n.id === edge.to);
          if (!from || !to) return null;
          const delay = i / Math.max(edges.length, 1);
          const show = edgeProgress > delay;
          return (
            <g key={`${edge.from}-${edge.to}-${i}`}>
              <motion.line
                x1={`${from.x}%`}
                y1={`${from.y}%`}
                x2={`${to.x}%`}
                y2={`${to.y}%`}
                stroke="#94a3b8"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{
                  pathLength: show ? 1 : 0,
                  opacity: show ? 1 : 0,
                }}
                transition={{ duration: 0.7 }}
                style={{ pathLength: show ? 1 : 0 } as never}
              />
              {edge.label && show ? (
                <text
                  x={`${(from.x + to.x) / 2}%`}
                  y={`${(from.y + to.y) / 2 - 3}%`}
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

      {nodes.map((node, i) => {
        const show = i < visibleNodes;
        return (
          <motion.div
            key={node.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
            style={{ left: `${node.x}%`, top: `${node.y}%` }}
            initial={{ scale: 0, opacity: 0 }}
            animate={
              show
                ? { scale: 1, opacity: 1 }
                : { scale: 0.6, opacity: 0 }
            }
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            <VisualIcon id={node.icon || "generic"} className="h-10 w-10" />
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-sm">
              {node.label}
            </span>
          </motion.div>
        );
      })}

      {caption ? (
        <div className="absolute bottom-3 left-1/2 w-[90%] max-w-lg -translate-x-1/2 rounded-2xl bg-white/90 px-4 py-2 text-center shadow-sm border border-slate-200">
          {/[\\^_{}]/.test(caption) ? (
            <KatexLine latex={caption} display={false} className="text-base!" />
          ) : (
            <p className="text-sm text-slate-700">{caption}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
