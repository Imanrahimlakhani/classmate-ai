"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { PrepPhase } from "@/lib/teacher/prepCopy";

export function MissAyeshaMascot({
  phase,
  className,
  size = 120,
}: {
  phase: PrepPhase;
  className?: string;
  size?: number;
}) {
  const reduce = useReducedMotion();
  const sad = phase === "failed";
  const mic = phase === "voicing";
  const glass = phase === "understanding" || phase === "scanning";
  const chalk = phase === "planning" || phase === "verifying" || phase === "explaining";

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      className={cn("mascot-slot drop-shadow-md", className)}
      aria-hidden
      animate={
        reduce
          ? undefined
          : sad
            ? { y: [0, 2, 0] }
            : { y: [0, -4, 0] }
      }
      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
    >
      {/* Desk */}
      <ellipse cx="80" cy="142" rx="48" ry="8" fill="#cbd5e1" opacity="0.7" />
      <rect x="40" y="118" width="80" height="12" rx="3" fill="#94a3b8" />

      {/* Body / hijab silhouette */}
      <ellipse cx="80" cy="88" rx="36" ry="42" fill="#7c3aed" />
      <ellipse cx="80" cy="78" rx="28" ry="30" fill="#fde68a" />
      {/* Hijab fringe */}
      <path
        d="M52 70 Q80 40 108 70 L108 95 Q80 110 52 95 Z"
        fill="#6d28d9"
      />
      <ellipse cx="80" cy="82" rx="22" ry="24" fill="#fde68a" />

      {/* Eyes */}
      <ellipse cx="70" cy="80" rx="4" ry={sad ? 2 : 5} fill="#1e293b" />
      <ellipse cx="90" cy="80" rx="4" ry={sad ? 2 : 5} fill="#1e293b" />
      {sad ? (
        <path
          d="M72 96 Q80 90 88 96"
          stroke="#be123c"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M72 94 Q80 102 88 94"
          stroke="#be123c"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      )}

      {/* Props */}
      {glass ? (
        <g>
          <circle cx="118" cy="70" r="14" fill="none" stroke="#0ea5e9" strokeWidth="3" />
          <line x1="128" y1="80" x2="140" y2="94" stroke="#0ea5e9" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : null}
      {chalk ? (
        <motion.g
          animate={reduce ? undefined : { rotate: [-8, 8, -8] }}
          transition={{ duration: 1.2, repeat: Infinity }}
          style={{ transformOrigin: "120px 100px" }}
        >
          <rect x="112" y="96" width="28" height="6" rx="2" fill="#f8fafc" stroke="#94a3b8" />
          <rect x="136" y="96" width="6" height="6" rx="1" fill="#f43f5e" />
        </motion.g>
      ) : null}
      {mic ? (
        <g>
          <rect x="118" y="78" width="14" height="22" rx="7" fill="#334155" />
          <rect x="122" y="100" width="6" height="14" fill="#64748b" />
          {!reduce
            ? [0, 1, 2].map((i) => (
                <motion.circle
                  key={i}
                  cx="125"
                  cy="88"
                  r={10 + i * 6}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  initial={{ opacity: 0.6, scale: 0.6 }}
                  animate={{ opacity: 0, scale: 1.3 }}
                  transition={{
                    duration: 1.4,
                    repeat: Infinity,
                    delay: i * 0.35,
                  }}
                />
              ))
            : null}
        </g>
      ) : null}
      {phase === "ready" ? (
        <text x="118" y="64" fontSize="22">
          ✨
        </text>
      ) : null}
    </motion.svg>
  );
}
