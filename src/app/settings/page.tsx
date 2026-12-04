"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthGate } from "@/components/auth/AuthGate";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api/client";

type LearningLevel = "beginner" | "intermediate" | "advanced";

export default function SettingsPage() {
  const { preferredLanguage, setPreferredLanguageLocal, signOut, refreshProfile, profile } =
    useAuth();
  const router = useRouter();
  const [language, setLanguage] = useState<"en" | "ur">(preferredLanguage);
  const [level, setLevel] = useState<LearningLevel>(
    (profile?.learningLevel as LearningLevel) ?? "intermediate",
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function savePreferences() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch("/api/me", {
        method: "PATCH",
        body: JSON.stringify({
          preferredLanguage: language,
          learningLevel: level,
        }),
      });
      setPreferredLanguageLocal(language);
      await refreshProfile();
      setMessage("Preferences saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await signOut();
    router.push("/login");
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
              <CardTitle>Your learning profile</CardTitle>
              <CardDescription>
                Nickname, grade, subjects, and how you learn — this personalizes
                every lesson.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-foreground-muted mb-3">
                {profile?.profile?.nickname
                  ? `Signed in as ${profile.profile.nickname} · ${profile.profile.grade || ""}`
                  : "Complete onboarding so your teacher can know you."}
              </p>
              <Link href="/onboarding?edit=1">
                <Button type="button" variant="secondary">
                  Update my profile
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
              <CardDescription>
                Tune how ClassMate AI explains things for you.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-foreground-muted">
                  Preferred language
                </legend>
                <div className="flex gap-2">
                  {(
                    [
                      ["en", "English"],
                      ["ur", "Urdu"],
                    ] as const
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className={`rounded-xl border px-4 py-2 text-sm font-medium ${
                        language === code
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-surface"
                      }`}
                      onClick={() => setLanguage(code)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-foreground-muted">
                  Learning level
                </legend>
                <select
                  className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as LearningLevel)}
                  aria-label="Learning level"
                >
                  <option value="beginner">Beginner — more scaffolding</option>
                  <option value="intermediate">Intermediate — balanced</option>
                  <option value="advanced">Advanced — concise depth</option>
                </select>
              </fieldset>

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

              <Button type="button" onClick={savePreferences} loading={saving}>
                Save preferences
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Button
                type="button"
                variant="danger"
                className="w-full"
                onClick={handleLogout}
              >
                Log out
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    </AuthGate>
  );
}