import Link from "next/link";
import { cn } from "@/lib/utils";
import { MissAyeshaMark } from "@/components/brand/MissAyeshaMark";

export interface LogoProps {
  className?: string;
  href?: string | null;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
  /** Hide mascot (e.g. dense university UI). */
  hideMascot?: boolean;
  /** Show only the mark (collapsed sidebar). */
  markOnly?: boolean;
}

const textSizes = {
  sm: "text-lg",
  md: "text-xl",
  lg: "text-2xl",
};

const markSizes = {
  sm: 28,
  md: 36,
  lg: 44,
};

export function Logo({
  className,
  href = "/",
  showTagline = false,
  size = "md",
  hideMascot = false,
  markOnly = false,
}: LogoProps) {
  const mark = markSizes[size];
  const content = markOnly ? (
    <span className={cn("inline-flex items-center", className)}>
      <MissAyeshaMark size={mark} />
    </span>
  ) : (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 text-foreground",
        className,
      )}
    >
      {!hideMascot ? <MissAyeshaMark size={mark} /> : null}
      <span className="flex flex-col leading-tight">
        <span
          className={cn(
            "font-display font-semibold tracking-tight",
            textSizes[size],
          )}
        >
          ClassMate <span className="text-primary">AI</span>
        </span>
        {showTagline ? (
          <span className="text-xs font-normal text-foreground-muted">
            Your personal AI teacher
          </span>
        ) : null}
      </span>
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="rounded-[var(--radius-control)] focus-visible:outline-none"
        aria-label="ClassMate AI home"
      >
        {content}
      </Link>
    );
  }

  return content;
}
