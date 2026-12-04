"use client";

import { useState } from "react";
import { Coins } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/app/PageShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api/client";
import { config } from "@/lib/config";
import { cn } from "@/lib/utils";

export default function CreditsPage() {
  const { credits, refreshProfile } = useAuth();
  const [selected, setSelected] = useState<number>(
    config.credits.topUpPresets[config.credits.topUpPresets.length - 1] ?? 1000,
  );
  const [loading, setLoading] = useState(false);

  async function addCredits(amount: number) {
    setLoading(true);
    try {
      const res = await apiFetch<{ credits: number; added: number }>(
        "/api/credits/top-up",
        {
          method: "POST",
          body: JSON.stringify({ amount }),
        },
      );
      await refreshProfile();
      toast.success(`Added ${res.added} credits. Balance: ${res.credits}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add credits.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell className="py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">
          Credits
        </h1>
        <p className="text-sm text-foreground-muted mt-1">
          Written lessons are free. Visual lessons cost credits.
        </p>
      </div>

      <section className="rounded-[var(--radius-card)] border border-border bg-gradient-to-br from-primary-soft/80 to-surface p-6">
        <p className="text-sm text-foreground-muted flex items-center gap-2">
          <Coins className="h-4 w-4 text-primary" /> Your balance
        </p>
        <p className="font-display text-4xl font-semibold mt-2">
          {credits}
          <span className="text-base font-medium text-foreground-muted ml-2">
            credits
          </span>
        </p>
        <p className="text-xs text-foreground-muted mt-2">
          About {Math.floor(credits / config.credits.videoCost)} visual lessons
          remaining.
        </p>
      </section>

      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5 space-y-3">
        <h2 className="font-semibold">What costs credits?</h2>
        <ul className="text-sm text-foreground-muted space-y-1">
          <li>✓ Tell answer — free</li>
          <li>📖 Explain — free</li>
          <li>
            🎬 Visual lesson — {config.credits.videoCost} credits each
          </li>
        </ul>
      </section>

      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5 space-y-4">
        <h2 className="font-semibold">Demo top-up</h2>
        <p className="text-xs text-foreground-muted">
          Clearly labeled demo credits for buildathon testing — no payment.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {config.credits.topUpPresets.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setSelected(amount)}
              className={cn(
                "rounded-[var(--radius-control)] border px-3 py-3 text-sm font-medium",
                selected === amount
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border hover:border-primary/40",
              )}
            >
              +{amount}
            </button>
          ))}
        </div>
        <Button
          className="w-full"
          loading={loading}
          onClick={() => void addCredits(selected)}
        >
          Add {selected} demo credits
        </Button>
      </section>
    </PageShell>
  );
}
