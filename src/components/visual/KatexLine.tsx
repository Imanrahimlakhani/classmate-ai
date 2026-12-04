"use client";

import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/utils";

export function KatexLine({
  latex,
  highlight,
  className,
  display = true,
}: {
  latex: string;
  highlight?: string[];
  className?: string;
  display?: boolean;
}) {
  const html = useMemo(() => {
    let src = String(latex || "").trim().replace(/^\$+|\$+$/g, "");
    if (highlight?.length) {
      for (const term of highlight) {
        const t = term.trim();
        if (!t) continue;
        // Soft highlight via \htmlClass if available; fallback wrap with color.
        src = src.replaceAll(
          t,
          `\\textcolor{hotpink}{${t}}`,
        );
      }
    }
    try {
      return katex.renderToString(src, {
        throwOnError: false,
        displayMode: display,
        strict: "ignore",
        trust: true,
      });
    } catch {
      return src;
    }
  }, [latex, highlight, display]);

  return (
    <div
      className={cn("font-[family-name:var(--font-hand)] text-2xl sm:text-3xl leading-relaxed", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
