import { cn } from "@/lib/utils";

/** Friendly Miss Ayesha teacher mark — book + spark. */
export function MissAyeshaMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={cn("shrink-0 mascot-slot", className)}
    >
      <rect width="48" height="48" rx="14" fill="var(--primary-soft)" />
      {/* Book */}
      <path
        d="M14 15.5c0-.8.6-1.5 1.5-1.5H24v22H15.5A1.5 1.5 0 0 1 14 34.5v-19z"
        fill="var(--primary)"
        opacity="0.9"
      />
      <path
        d="M34 15.5c0-.8-.6-1.5-1.5-1.5H24v22h8.5a1.5 1.5 0 0 0 1.5-1.5v-19z"
        fill="var(--primary)"
      />
      <path d="M24 14v22" stroke="white" strokeWidth="1.5" opacity="0.85" />
      <path
        d="M17 20h4M17 24h5M17 28h3.5"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.75"
      />
      <path
        d="M27 20h4M27 24h5M27 28h3.5"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Spark */}
      <path
        d="M37.5 10.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"
        fill="var(--accent)"
      />
      <circle cx="12.5" cy="37" r="2" fill="var(--accent)" opacity="0.85" />
    </svg>
  );
}
