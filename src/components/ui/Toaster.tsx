"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="system"
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "rounded-[var(--radius-card)] border border-border bg-surface text-foreground shadow-[var(--shadow-card)]",
          title: "font-medium",
          description: "text-foreground-muted",
        },
      }}
    />
  );
}

export { toast } from "sonner";
