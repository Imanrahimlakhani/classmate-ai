import { cn } from "@/lib/utils";

export function StepProgress({
  steps,
  current,
  className,
}: {
  steps: number;
  current: number;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center gap-1.5", className)}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={steps}
      aria-valuenow={current + 1}
      aria-label={`Step ${current + 1} of ${steps}`}
    >
      {Array.from({ length: steps }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-2.5 flex-1 rounded-full transition-colors",
            i <= current ? "bg-primary" : "bg-border",
          )}
        />
      ))}
    </div>
  );
}
