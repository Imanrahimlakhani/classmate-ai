"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fills ~80% of the 16:9 stage — content centered, never cropped off-canvas. */
export function SceneFrame({
  children,
  className,
  fill = false,
}: {
  children: ReactNode;
  className?: string;
  /** Use full stage (diagrams that need absolute %). */
  fill?: boolean;
}) {
  return (
    <div
      className={cn(
        "box-border flex h-full w-full min-h-0 max-w-full items-center justify-center overflow-x-hidden overflow-y-auto",
        fill ? "p-2 sm:p-3" : "px-[8%] py-[6%]",
        "[&_.scene-label]:text-[clamp(1rem,2.2vw,1.75rem)]",
        "[&_.scene-number]:text-[clamp(1.5rem,3.2vw,2.5rem)]",
        "[&_.scene-body]:text-[clamp(0.95rem,1.8vw,1.35rem)]",
        className,
      )}
    >
      {fill ? (
        children
      ) : (
        <div className="flex h-full w-full max-w-[min(100%,56rem)] max-h-full flex-col items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}
