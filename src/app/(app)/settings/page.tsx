"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageShell } from "@/components/app/PageShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { applyTheme } from "@/components/providers/StageProvider";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api/client";
import { toast } from "sonner";

type LearningLevel = "beginner" | "intermediate" | "advanced";

export default function SettingsPage() {
  const {
    preferredLanguage,
    setPreferredLanguageLocal,
    signOut,
    refreshProfile,
    profile,
  } = useAuth();
  const router = useRouter();
  const [language, setLanguage] = useState<"en" | "ur">(preferredLanguage);
  const [level, setLevel] = useState<LearningLevel>(
    (profile?.learningLevel as LearningLevel) ?? "intermediate",
  );
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [saving, setSaving] = useState(false);
  const a11y = profile?.profile?.accessibility;

  async function savePreferences() {
    setSaving(true);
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
      toast.success("Preferences saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell className="py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">
          Settings
        </h1>
        <p className="text-sm text-foreground-muted mt-1">
          Profile, accessibility, appearance, and account.
        </p>
      </div>

      <Section title="Profile" desc="Edit onboarding answers anytime.">
        <p className="text-sm text-foreground-muted mb-3">
          {profile?.profile?.nickname
            ? `Signed in as ${profile.profile.nickname}`
            : "Complete onboarding so your teacher can know you."}
        </p>
        <Link href="/onboarding?edit=1">
          <Button type="button" variant="secondary">
            Edit profile / re-run onboarding
          </Button>
        </Link>
      </Section>

      <Section title="Language & script" desc="UI + teacher language preference.">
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
              className={`rounded-[var(--radius-control)] border px-4 py-2 text-sm font-medium ${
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
        <div className="mt-4">
          <label className="text-sm font-medium text-foreground-muted">
            Learning level
          </label>
          <select
            className="mt-1.5 h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm"
            value={level}
            onChange={(e) => setLevel(e.target.value as LearningLevel)}
          >
            <option value="beginner">Beginner — more scaffolding</option>
            <option value="intermediate">Intermediate — balanced</option>
            <option value="advanced">Advanced — concise depth</option>
          </select>
        </div>
        <Button className="mt-4" loading={saving} onClick={() => void savePreferences()}>
          Save preferences
        </Button>
      </Section>

      <Section title="Accessibility" desc="From onboarding — re-edit in profile.">
        <ul className="text-sm space-y-1 text-foreground-muted">
          <li>Read aloud: {a11y?.readAloud ? "On" : "Off"}</li>
          <li>Larger text: {a11y?.biggerText || a11y?.largeText ? "On" : "Off"}</li>
          <li>Simpler words: {a11y?.simplerWords ? "On" : "Off"}</li>
          <li>Dyslexia-friendly: {a11y?.dyslexiaFriendly ? "On" : "Off"}</li>
          <li>High contrast: {a11y?.highContrast ? "On" : "Off"}</li>
        </ul>
      </Section>

      <Section title="Appearance" desc="Light, dark, or system.">
        <div className="flex flex-wrap gap-2">
          {(["light", "dark", "system"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`rounded-[var(--radius-control)] border px-4 py-2 text-sm capitalize ${
                theme === t
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border"
              }`}
              onClick={() => {
                setTheme(t);
                applyTheme(t);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Credits & usage">
        <Link href="/credits">
          <Button variant="secondary">Open credits</Button>
        </Link>
      </Section>

      <Section title="Account" desc="Session and dangerous actions.">
        <Button
          type="button"
          variant="danger"
          onClick={async () => {
            await signOut();
            router.push("/login");
          }}
        >
          Log out
        </Button>
        <p className="mt-3 text-xs text-foreground-muted">
          Password reset is available from the login screen. Account deletion:
          contact support for the demo.
        </p>
      </Section>
    </PageShell>
  );
}

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5 space-y-3">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {desc ? <p className="text-sm text-foreground-muted mt-0.5">{desc}</p> : null}
      </div>
      {children}
    </section>
  );
}
