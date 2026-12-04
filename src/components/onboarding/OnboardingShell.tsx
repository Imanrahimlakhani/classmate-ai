"use client";

import { MissAyeshaMark } from "@/components/brand/MissAyeshaMark";
import { Button } from "@/components/ui/Button";
import { StepProgress } from "@/components/ui/StepProgress";
import { cn } from "@/lib/utils";

export function OnboardingShell({
  stepIndex,
  stepCount,
  title,
  subtitle,
  reaction,
  children,
  onBack,
  onSkip,
  onNext,
  nextLabel = "Next",
  skipLabel = "Skip",
  backLabel = "Back",
  nextDisabled,
  nextLoading,
  hideSkip,
  hideNext,
}: {
  stepIndex: number;
  stepCount: number;
  title: string;
  subtitle?: string;
  reaction: string;
  children: React.ReactNode;
  onBack?: () => void;
  onSkip?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  skipLabel?: string;
  backLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  hideSkip?: boolean;
  hideNext?: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <StepProgress
        steps={stepCount}
        current={Math.min(stepIndex, stepCount - 1)}
        className="mb-6"
      />

      <div className="grid gap-4 sm:grid-cols-[88px_1fr] sm:items-start">
        <aside className="hidden sm:flex flex-col items-center gap-2 pt-2">
          <MissAyeshaMark size={72} className="drop-shadow-sm" />
          <p
            key={reaction}
            className="text-center text-xs leading-snug text-foreground-muted transition-opacity"
          >
            {reaction}
          </p>
        </aside>

        <div
          className={cn(
            "rounded-[var(--radius-card)] border border-border bg-surface/95 p-5 sm:p-7",
            "shadow-[var(--shadow-card)] backdrop-blur-sm",
          )}
        >
          <div className="sm:hidden mb-4 flex items-start gap-3">
            <MissAyeshaMark size={48} />
            <p className="text-sm text-foreground-muted pt-1">{reaction}</p>
          </div>

          <h1 className="font-display text-2xl sm:text-[1.65rem] font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 text-sm text-foreground-muted">{subtitle}</p>
          ) : null}

          <div className="mt-6 space-y-4">{children}</div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {onBack ? (
                <Button type="button" variant="ghost" size="sm" onClick={onBack}>
                  {backLabel}
                </Button>
              ) : (
                <span />
              )}
              {!hideSkip && onSkip ? (
                <Button type="button" variant="ghost" size="sm" onClick={onSkip}>
                  {skipLabel}
                </Button>
              ) : null}
            </div>
            {!hideNext && onNext ? (
              <Button
                type="button"
                onClick={onNext}
                disabled={nextDisabled}
                loading={nextLoading}
              >
                {nextLabel}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SelectCard({
  emoji,
  title,
  blurb,
  selected,
  onClick,
}: {
  emoji: string;
  title: string;
  blurb?: string;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex w-full items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3.5 text-left transition-colors",
        selected
          ? "border-primary bg-primary-soft text-foreground shadow-sm"
          : "border-border bg-background/60 hover:border-border-strong",
      )}
    >
      <span className="text-2xl leading-none" aria-hidden>
        {emoji}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {blurb ? (
          <span className="mt-0.5 block text-xs text-foreground-muted">
            {blurb}
          </span>
        ) : null}
      </span>
    </button>
  );
}
