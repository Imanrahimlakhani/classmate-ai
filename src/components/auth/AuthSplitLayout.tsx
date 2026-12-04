"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Languages, Sparkles } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { MissAyeshaMark } from "@/components/brand/MissAyeshaMark";
import { cn } from "@/lib/utils";

const LINES = [
  "Explains it until you get it — in English or اردو",
  "Your patient AI teacher for homework that actually sticks",
  "Verified steps. Warm coaching. No judgment.",
];

export function AuthSplitLayout({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const [lineIndex, setLineIndex] = useState(0);
  useEffect(() => {
    const t = window.setInterval(
      () => setLineIndex((i) => (i + 1) % LINES.length),
      4200,
    );
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <aside className="brand-atmosphere relative hidden lg:flex flex-col justify-between border-r border-border px-10 py-10 xl:px-14">
        <Logo size="lg" showTagline />
        <div className="space-y-8">
          <div className="flex items-start gap-4">
            <MissAyeshaMark size={64} />
            <div>
              <p className="text-sm font-medium uppercase tracking-wide text-primary">
                Miss Ayesha
              </p>
              <p
                key={lineIndex}
                className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground max-w-md transition-opacity duration-500"
              >
                {LINES[lineIndex]}
              </p>
            </div>
          </div>
          <ul className="space-y-3 text-sm text-foreground">
            <TrustBullet icon={<CheckCircle2 className="h-4 w-4" />}>
              Verified answers ✓
            </TrustBullet>
            <TrustBullet icon={<Sparkles className="h-4 w-4" />}>
              Learns your level
            </TrustBullet>
            <TrustBullet icon={<Languages className="h-4 w-4" />}>
              Free to start
            </TrustBullet>
          </ul>
        </div>
        <p className="text-xs text-foreground-muted">
          Built for DevFest Pakistan · Agents of Change
        </p>
      </aside>

      <main className="flex flex-col px-4 py-8 sm:px-8 lg:px-12">
        <div className="lg:hidden mb-8 flex items-center justify-between gap-3">
          <Logo size="md" />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 text-sm text-foreground-muted">{subtitle}</p>
          ) : null}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

function TrustBullet({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-border/80 bg-surface/70 px-3 py-2.5">
      <span className="text-primary">{icon}</span>
      <span className="font-medium">{children}</span>
    </li>
  );
}

export function AuthDivider({ label = "or" }: { label?: string }) {
  return (
    <div className="relative py-2">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className={cn("bg-background px-2 text-foreground-muted")}>
          {label}
        </span>
      </div>
    </div>
  );
}
