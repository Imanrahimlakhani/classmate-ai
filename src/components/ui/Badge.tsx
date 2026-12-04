import { cn } from "@/lib/utils";

const variants = {
  default: "bg-primary-soft text-primary border-transparent",
  neutral: "bg-background text-foreground-muted border-border",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-amber-900 dark:text-warning border-transparent",
  info: "bg-info-soft text-sky-800 dark:text-info border-transparent",
  accent: "bg-accent-soft text-orange-800 dark:text-accent border-transparent",
  verified:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-success-soft dark:text-success dark:border-transparent",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: keyof typeof variants;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--radius-chip)] border px-2.5 py-1 text-xs font-medium",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
