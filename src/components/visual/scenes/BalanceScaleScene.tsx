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
  const n = Math.max(visual.left.length, visual.right.length, 1);
  const stepIdx =
    beatIndex !== undefined
      ? Math.min(n - 1, Math.max(0, beatIndex))
      : Math.min(n - 1, Math.floor(Math.max(progress, 0) * n));

  const leftExpr = visual.left[Math.min(stepIdx, visual.left.length - 1)] || "";
  const rightExpr =
    visual.right[Math.min(stepIdx, visual.right.length - 1)] || "";

  const tiltArr = visual.tilt?.length ? visual.tilt : [0];
  // Map progress within the current step to a quick tilt → re-level
  const localT =
    beatIndex !== undefined
      ? 0.5
      : n <= 1
        ? progress
        : (progress * n) % 1;
  const baseTilt = tiltArr[Math.min(stepIdx, tiltArr.length - 1)] ?? 0;
  // Every algebra step is balanced: brief tip then settle to 0
  const animTilt =
    Math.abs(baseTilt) < 0.05
      ? localT < 0.22
        ? (stepIdx % 2 === 0 ? 0.4 : -0.4) * (1 - localT / 0.22)
        : 0
      : baseTilt * (localT < 0.5 ? 1 : Math.max(0, 1 - (localT - 0.5) * 2));

  const rotate = animTilt * 10;
  const leveled = Math.abs(animTilt) < 0.08;
  const isCheck =
    /^-?\d+(\.\d+)?$/.test(leftExpr.trim()) &&
    leftExpr.trim() === rightExpr.trim();

  return (
    <SceneFrame className="relative !px-[2%] !py-[2%]">
      <div className="relative flex h-full w-full flex-col items-center justify-center">
        <svg
          viewBox="0 0 640 360"
          className="h-full w-full max-h-full"
          role="img"
          aria-label="Balance scale with both sides of the equation"
        >
          {/* Base */}
          <rect x="292" y="300" width="56" height="16" rx="4" fill="#94a3b8" />
          <polygon points="320,168 340,300 300,300" fill="#64748b" />

          {/* Fulcrum tip */}
          <polygon points="320,150 338,172 302,172" fill="#475569" />

          {/* Beam group (rotates around fulcrum) */}
          <g
            style={{
              transformOrigin: "320px 160px",
              transform: `rotate(${rotate}deg)`,
              transition: "transform 280ms cubic-bezier(0.34, 1.2, 0.64, 1)",
            }}
          >
            <rect
              x="70"
              y="154"
              width="500"
              height="12"
              rx="6"
              fill="#334155"
            />
            {/* Left hanger */}
            <line
              x1="120"
              y1="160"
              x2="120"
              y2="198"
              stroke="#64748b"
              strokeWidth="3"
            />
            {/* Right hanger */}
            <line
              x1="520"
              y1="160"
              x2="520"
              y2="198"
              stroke="#64748b"
              strokeWidth="3"
            />

            {/* Left pan */}
            <g>
              <path
                d="M40 198 Q120 248 200 198"
                fill="#e0f2fe"
                stroke="#0284c7"
                strokeWidth="3"
              />
              <ellipse
                cx="120"
                cy="198"
                rx="80"
                ry="10"
                fill="#bae6fd"
                stroke="#0284c7"
                strokeWidth="2"
              />
              <text
                x="120"
                y="188"
                textAnchor="middle"
                fill="#0369a1"
                fontSize="11"
                fontWeight="700"
              >
                LHS
              </text>
              {/* ForeignObject for KaTeX */}
              <foreignObject x="40" y="200" width="160" height="70">
                <div className="flex h-full w-full items-center justify-center px-1">
                  <KatexLine
                    latex={leftExpr}
                    display={false}
                    className="!text-[clamp(0.95rem,2.2vw,1.55rem)] !leading-tight text-[#0284c7]"
                  />
                </div>
              </foreignObject>
            </g>

            {/* Right pan */}
            <g>
              <path
                d="M440 198 Q520 248 600 198"
                fill="#ffe4e6"
                stroke="#f43f5e"
                strokeWidth="3"
              />
              <ellipse
                cx="520"
                cy="198"
                rx="80"
                ry="10"
                fill="#fecdd3"
                stroke="#f43f5e"
                strokeWidth="2"
              />
              <text
                x="520"
                y="188"
                textAnchor="middle"
                fill="#e11d48"
                fontSize="11"
                fontWeight="700"
              >
                RHS
              </text>
              <foreignObject x="440" y="200" width="160" height="70">
                <div className="flex h-full w-full items-center justify-center px-1">
                  <KatexLine
                    latex={rightExpr}
                    display={false}
                    className="!text-[clamp(0.95rem,2.2vw,1.55rem)] !leading-tight text-[#f43f5e]"
                  />
                </div>
              </foreignObject>
            </g>
          </g>
        </svg>

        <p
          className={`pointer-events-none absolute bottom-2 left-0 right-0 text-center text-sm font-semibold sm:text-base ${
            leveled ? "text-emerald-600" : "text-amber-600"
          }`}
        >
          {isCheck && leveled
            ? `${leftExpr} = ${rightExpr} ✓`
            : leveled
              ? "Balanced ✓"
              : "Unbalanced — keep both sides equal"}
        </p>
      </div>
    </SceneFrame>
  );
}
