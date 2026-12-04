import { Skeleton } from "@/components/ui/Skeleton";

export function AuthLoadingSkeleton({
  label = "Loading your session",
}: {
  label?: string;
}) {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="w-full max-w-sm space-y-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-[var(--radius-card)]" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-3/4" />
      </div>
      <p className="text-sm text-foreground-muted">{label}</p>
    </div>
  );
}
