import Link from "next/link";
import { cn } from "@/lib/utils";

export interface LogoProps {
  className?: string;
  href?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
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

function LogoMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className="shrink-0"
    >
      <rect width="48" height="48" rx="14" fill="#EFF6FF" />
      <path
        d="M12 16h24v3H12v-3zm0 7h18v2.5H12V23zm0 6.5h22v2.5H12v-2.5zm0 6.5h14v2.5H12V36z"
        fill="#2563EB"
      />
      <circle cx="34" cy="34" r="7" fill="#2563EB" />
      <path
        d="M32.2 34l1.3 1.4 2.8-3"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({
  className,
  href = "/",
  showTagline = false,
  size = "md",
}: LogoProps) {
  const mark = markSizes[size];
  const content = (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 text-foreground",
        className,
      )}
    >
      <LogoMark size={mark} />
      <span className="flex flex-col leading-tight">
        <span
          className={cn("font-display font-semibold tracking-tight", textSizes[size])}
        >
          ClassMate{" "}
          <span className="text-primary">AI</span>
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
      <Link href={href} className="rounded-lg focus-visible:outline-none" aria-label="ClassMate AI home">
        {content}
      </Link>
    );
  }

  return content;
}