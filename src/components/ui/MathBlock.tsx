"use client";

import "katex/dist/katex.min.css";
import { BlockMath, InlineMath } from "react-katex";
import { cn } from "@/lib/utils";

export function MathBlock({
  latex,
  display = true,
  className,
}: {
  latex: string;
  display?: boolean;
  className?: string;
}) {
  const safe = latex.trim();
  if (!safe) return null;
  try {
    return (
      <div className={cn(display && "overflow-x-auto", className)}>
        {display ? <BlockMath math={safe} /> : <InlineMath math={safe} />}
      </div>
    );
  } catch {
    return (
      <code className={cn("font-hand text-base text-foreground", className)}>
        {safe}
      </code>
    );
  }
}
