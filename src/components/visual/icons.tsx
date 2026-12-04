"use client";

import type { IconId } from "@/lib/schemas/visualLesson";

/** Rich SVG icons for explainer diagrams — not tiny emoji boxes. */
export function VisualIcon({
  id,
  className = "h-12 w-12",
}: {
  id: IconId | string;
  className?: string;
}) {
  const common = {
    className,
    viewBox: "0 0 64 64",
    fill: "none",
    "aria-hidden": true as const,
  };

  switch (id) {
    case "sun":
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="12" fill="#FBBF24" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="32"
              y1="32"
              x2={32 + Math.cos((deg * Math.PI) / 180) * 26}
              y2={32 + Math.sin((deg * Math.PI) / 180) * 26}
              stroke="#F59E0B"
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
    case "water":
      return (
        <svg {...common}>
          <path
            d="M32 8 C32 8 12 32 12 42 a20 20 0 0 0 40 0 C52 32 32 8 32 8z"
            fill="#38BDF8"
          />
          <ellipse cx="26" cy="40" rx="4" ry="6" fill="#E0F2FE" opacity="0.7" />
        </svg>
      );
    case "co2":
      return (
        <svg {...common}>
          <circle cx="22" cy="32" r="10" fill="#94A3B8" />
          <circle cx="40" cy="28" r="8" fill="#64748B" />
          <circle cx="38" cy="42" r="7" fill="#475569" />
          <text x="18" y="36" fontSize="8" fill="white" fontWeight="700">
            CO₂
          </text>
        </svg>
      );
    case "o2":
      return (
        <svg {...common}>
          <circle cx="24" cy="32" r="11" fill="#34D399" />
          <circle cx="42" cy="32" r="11" fill="#10B981" />
          <text x="18" y="36" fontSize="10" fill="white" fontWeight="700">
            O₂
          </text>
        </svg>
      );
    case "leaf":
      return (
        <svg {...common}>
          <path
            d="M12 44 C12 20 32 8 52 12 C48 40 28 52 12 44Z"
            fill="#4ADE80"
          />
          <path
            d="M18 40 C28 28 38 20 48 16"
            stroke="#166534"
            strokeWidth="2"
            fill="none"
          />
        </svg>
      );
    case "chloroplast":
      return (
        <svg {...common}>
          <ellipse cx="32" cy="32" rx="26" ry="16" fill="#86EFAC" stroke="#166534" strokeWidth="2" />
          <ellipse cx="32" cy="32" rx="18" ry="8" fill="#4ADE80" />
          <ellipse cx="24" cy="30" rx="4" ry="2" fill="#166534" opacity="0.5" />
          <ellipse cx="36" cy="34" rx="5" ry="2.5" fill="#166534" opacity="0.5" />
        </svg>
      );
    case "glucose":
      return (
        <svg {...common}>
          <polygon
            points="32,8 52,20 52,44 32,56 12,44 12,20"
            fill="#FDE68A"
            stroke="#D97706"
            strokeWidth="2"
          />
          <text x="20" y="36" fontSize="9" fill="#92400E" fontWeight="700">
            C₆
          </text>
        </svg>
      );
    case "cell":
      return (
        <svg {...common}>
          <ellipse cx="32" cy="32" rx="24" ry="20" fill="#FBCFE8" stroke="#DB2777" strokeWidth="2" />
          <circle cx="32" cy="32" r="8" fill="#F472B6" />
        </svg>
      );
    case "coin":
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="20" fill="#FBBF24" stroke="#B45309" strokeWidth="3" />
          <circle cx="32" cy="32" r="14" fill="none" stroke="#F59E0B" strokeWidth="2" />
          <text x="27" y="37" fontSize="14" fill="#92400E" fontWeight="700">
            $
          </text>
        </svg>
      );
    case "ledger":
      return (
        <svg {...common}>
          <rect x="14" y="10" width="36" height="44" rx="3" fill="#FEF3C7" stroke="#92400E" strokeWidth="2" />
          <line x1="20" y1="22" x2="44" y2="22" stroke="#D97706" strokeWidth="1.5" />
          <line x1="20" y1="30" x2="44" y2="30" stroke="#D97706" strokeWidth="1.5" />
          <line x1="20" y1="38" x2="40" y2="38" stroke="#D97706" strokeWidth="1.5" />
          <line x1="32" y1="14" x2="32" y2="50" stroke="#B45309" strokeWidth="1.5" />
        </svg>
      );
    case "scale":
      return (
        <svg {...common}>
          <line x1="32" y1="14" x2="32" y2="28" stroke="#334155" strokeWidth="3" />
          <line x1="14" y1="28" x2="50" y2="28" stroke="#334155" strokeWidth="3" />
          <path d="M14 28 L8 42 L20 42 Z" fill="#38BDF8" />
          <path d="M50 28 L44 42 L56 42 Z" fill="#FB7185" />
          <circle cx="32" cy="12" r="4" fill="#0F172A" />
        </svg>
      );
    case "car":
      return (
        <svg {...common}>
          <rect x="10" y="28" width="44" height="16" rx="4" fill="#60A5FA" />
          <path d="M18 28 L24 18 H40 L46 28" fill="#93C5FD" />
          <circle cx="20" cy="46" r="5" fill="#1E293B" />
          <circle cx="44" cy="46" r="5" fill="#1E293B" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...common}>
          <path
            d="M10 32 H44 M36 20 L52 32 L36 44"
            stroke="#0EA5E9"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="12" y="12" width="40" height="40" rx="10" fill="#E2E8F0" />
          <circle cx="32" cy="32" r="8" fill="#94A3B8" />
        </svg>
      );
  }
}

function hexagonPoints({
  fill,
  stroke,
}: {
  fill: string;
  stroke: string;
}) {
  return (
    <polygon
      points="32,8 52,20 52,44 32,56 12,44 12,20"
      fill={fill}
      stroke={stroke}
      strokeWidth="2"
    />
  );
}
