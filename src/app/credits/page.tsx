"use client";

import Link from "next/link";
import { useState } from "react";
import { Coins } from "lucide-react";
import { AuthGate } from "@/components/auth/AuthGate";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { apiFetch } from "@/lib/api/client";
import { config } from "@/lib/config";
import { cn } from "@/lib/utils";

export default function CreditsPage() {
  const { credits, refreshProfile } = useAuth();
  const [selected, setSelected] = useState<number>(
    config.credits.topUpPresets[config.credits.topUpPresets.length - 1] ?? 1000,
  );
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function addCredits(amount: number) {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ credits: number; added: number }>(
        "/api/credits/top-up",
        {
          method: "POST",
          body: JSON.stringify({ amount }),
        },
      );
      await refreshProfile();
      setMessage(`Added ${res.added} credits. New balance: ${res.credits}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add credits.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthGate>
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-4 sm:px-6">
            <Logo href="/dashboard" size="sm" />
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                Dashboard
              </Button>
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-lg px-4 py-8 sm:px-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-primary" aria-hidden />
                Credits
              </CardTitle>
              <CardDescription>
                Written lessons are free. Video lessons cost{" "}
                {config.credits.videoCost} credits each. New accounts start with{" "}
                {config.credits.registrationBonus} credits.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-2xl border border-border bg-primary-soft/40 px-4 py-5">
                <p className="text-sm text-foreground-muted">Your balance</p>
                <p className="font-display text-3xl font-semibold mt-1">
                  {credits}
                  <span className="text-base font-medium text-foreground-muted ml-2">
                    credits
                  </span>
                </p>
                <p className="text-xs text-foreground-muted mt-2">
                  About {Math.floor(credits / config.credits.videoCost)} video
                  lessons remaining.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">Add credits</p>
                <div className="grid grid-cols-2 gap-2">
                  {config.credits.topUpPresets.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setSelected(amount)}
                      className={cn(
                        "rounded-2xl border px-3 py-3 text-sm font-medium transition-colors",
                        selected === amount
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-surface hover:border-primary/40",
                      )}
                    >
                      +{amount}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  className="w-full"
                  loading={loading}
                  onClick={() => void addCredits(selected)}
                >
                  Add {selected} credits
                </Button>
                <p className="text-xs text-foreground-muted">
                  Demo top-ups for buildathon testing — no payment required.
                </p>
              </div>

              {message ? (
                <p className="text-sm text-emerald-700" role="status">
                  {message}
                </p>
              ) : null}
              {error ? (
                <p className="text-sm text-red-600" role="alert">
                  {error}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </main>
      </div>
    </AuthGate>
  );
}
