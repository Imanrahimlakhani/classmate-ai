"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fills the player stage safely — no nested aspect-ratio that overflows & crops. */
export function SceneFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "box-border flex h-full w-full min-h-0 max-w-full items-center justify-center overflow-x-hidden overflow-y-auto p-3 sm:p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}
