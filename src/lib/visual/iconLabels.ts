import type { IconId } from "@/lib/schemas/visualLesson";

export const ICON_KEYS = new Set([
  "sun",
  "water",
  "co2",
  "o2",
  "leaf",
  "glucose",
  "cell",
  "chloroplast",
  "arrow",
  "coin",
  "ledger",
  "scale",
  "car",
  "generic",
  "money",
  "cash",
  "book",
  "balance",
]);

const FRIENDLY: Record<string, string> = {
  sun: "Sunlight",
  water: "Water",
  co2: "CO₂",
  o2: "O₂",
  leaf: "Leaf",
  glucose: "Glucose",
  cell: "Cell",
  chloroplast: "Chloroplast",
  arrow: "",
  coin: "Money",
  ledger: "Accounts",
  scale: "Both sides",
  car: "Motion",
  generic: "",
};

export function friendlyIconLabel(icon: string | IconId): string {
  return FRIENDLY[String(icon).toLowerCase()] || "";
}

/** Strip internal icon/template ids used as human-facing titles. */
export function sanitizeDisplayLabel(raw: string, iconFallback?: string): string {
  const t = String(raw || "").trim();
  if (!t) return friendlyIconLabel(iconFallback || "") || "";
  if (ICON_KEYS.has(t.toLowerCase())) {
    return friendlyIconLabel(t) || friendlyIconLabel(iconFallback || "") || "";
  }
  return t;
}
