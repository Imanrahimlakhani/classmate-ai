"use client";

import { useEffect, useMemo, useRef } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/utils";

/** Normalize common escaped latex fragments from LLM output. */
function prepareLatex(raw: string): string {
  let src = String(raw || "").trim().replace(/^\$+|\$+$/g, "");
  // Turn literal backslash-rightarrow into real command if double-escaped
  src = src.replace(/\\\\rightarrow/g, "\\rightarrow");
  src = src.replace(/\\\\to\b/g, "\\to");
  // Bare arrow text → latex
  src = src.replace(/(^|[^\\])\brightarrow\b/g, "$1\\rightarrow");
  return src;
}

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
  const wrapRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    let src = prepareLatex(latex);
    if (highlight?.length) {
      for (const term of highlight) {
        const t = term.trim();
        if (!t) continue;
        src = src.replaceAll(t, `\\textcolor{hotpink}{${t}}`);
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

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const fit = () => {
      const katexEl = wrap.querySelector(".katex") as HTMLElement | null;
      if (!katexEl) return;
      katexEl.style.transform = "";
      katexEl.style.transformOrigin = "center center";
      const avail = wrap.clientWidth;
      const need = katexEl.scrollWidth;
      if (avail > 0 && need > avail) {
        const scale = Math.max(0.45, avail / need);
        katexEl.style.transform = `scale(${scale})`;
        katexEl.style.transformOrigin = "center center";
      }
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [html]);

  return (
    <div
      ref={wrapRef}
      className={cn(
        "max-w-full overflow-hidden font-[family-name:var(--font-hand)] text-2xl leading-relaxed sm:text-3xl [&_.katex]:inline-block",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
