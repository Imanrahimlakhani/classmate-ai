"use client";

import type { DiagramNode } from "@/lib/schemas/visualLesson";

const ICON_EMOJI: Record<DiagramNode["icon"], string> = {
  sun: "☀️",
  water: "💧",
  co2: "CO₂",
  o2: "O₂",
  leaf: "🍃",
  glucose: "🍬",
  cell: "🧫",
  arrow: "➡️",
  generic: "●",
};

export function DiagramIcon({
  icon,
  color,
  size = 40,
}: {
  icon: DiagramNode["icon"];
  color?: string;
  size?: number;
}) {
  return (
    <div
      className="flex items-center justify-center rounded-full border-2 border-white/70 shadow-md"
      style={{
        width: size,
        height: size,
        background: color || "#fff7ed",
        fontSize: icon === "co2" || icon === "o2" ? size * 0.28 : size * 0.45,
        fontWeight: 700,
      }}
      aria-hidden
    >
      {ICON_EMOJI[icon] || ICON_EMOJI.generic}
    </div>
  );
}
