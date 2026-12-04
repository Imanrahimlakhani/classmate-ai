"use client";

import { cn } from "@/lib/utils";

export function Chip({
  selected,
  disabled,
  className,
  children,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-chip)] border px-3.5 py-2 text-sm font-medium transition-colors",
        selected
          ? "border-primary bg-primary-soft text-primary"
          : "border-border bg-surface text-foreground hover:border-border-strong",
        disabled && "opacity-50 pointer-events-none",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
