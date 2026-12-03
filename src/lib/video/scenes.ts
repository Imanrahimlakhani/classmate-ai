import type { VideoScene } from "@/lib/schemas/lesson";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 8);
}

export function buildWhiteboardSvg(
  scene: VideoScene,
  width = 1280,
  height = 720,
): string {
  const lines = wrapText(scene.visualText, 42);
  const formulaLines = scene.formula ? wrapText(scene.formula, 40) : [];
  const title = escapeXml(scene.title);
  const typeLabel = escapeXml(scene.type.replaceAll("_", " "));

  const body = lines
    .map(
      (line, index) =>
        `<text x="96" y="${210 + index * 42}" font-size="28" fill="#0F172A" font-family="Georgia, serif">${escapeXml(line)}</text>`,
    )
    .join("\n");

  const formulas = formulaLines
    .map(
      (line, index) =>
        `<text x="96" y="${210 + lines.length * 42 + 36 + index * 40}" font-size="30" fill="#1D4ED8" font-family="Cambria Math, serif">${escapeXml(line)}</text>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#EEF4FF"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect x="48" y="48" width="${width - 96}" height="${height - 96}" rx="28" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="48" y="48" width="12" height="${height - 96}" rx="6" fill="#2563EB"/>
  <text x="96" y="110" font-size="18" fill="#2563EB" font-family="Segoe UI, sans-serif" font-weight="700">${typeLabel}</text>
  <text x="96" y="160" font-size="36" fill="#0F172A" font-family="Georgia, serif" font-weight="700">${title}</text>
  ${body}
  ${formulas}
  <text x="96" y="${height - 84}" font-size="18" fill="#64748B" font-family="Segoe UI, sans-serif">ClassMate AI</text>
</svg>`;
}
