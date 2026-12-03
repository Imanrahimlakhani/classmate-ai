import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

const variants = {
  default: "bg-primary-soft text-primary border border-blue-100",
  neutral: "bg-background text-foreground-muted border border-border",
  success: "bg-emerald-50 text-emerald-800 border border-emerald-100",
  warning: "bg-amber-50 text-amber-900 border border-amber-100",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof variants;
}

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}