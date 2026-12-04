"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { QuestionComposer } from "@/components/question/QuestionComposer";
import { InlineLessonLoader } from "@/components/lesson/InlineLessonLoader";
import { PageShell } from "@/components/app/PageShell";
import { Chip } from "@/components/ui/Chip";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { listLessons, type LessonSummary } from "@/lib/api/client";
import { cn } from "@/lib/utils";

function greetingLine(name: string): { hello: string; line: string } {
  const h = new Date().getHours();
  if (h < 12) return { hello: `Good morning, ${name}`, line: "Ready for a clear start?" };
  if (h < 17) return { hello: `Good afternoon, ${name}`, line: "What shall we untangle next?" };
  return { hello: `Good evening, ${name}`, line: "Evening study — I've got you." };
}

function suggestionChips(profile: ReturnType<typeof useAuth>["profile"]): string[] {
  const p = profile?.profile;
  const program = (p?.program || "").toLowerCase();
  const hard = p?.hardSubjects || [];
  const interests = p?.interests || [];
  const chips: string[] = [];

  const isAccounting =
    /account|finance|bba|commerce|audit|cma|acca|\bca\b/.test(program) ||
    hard.some((s) => /account|audit|tax|cost|ledger|partner/i.test(s));
  const isCs =
    /computer|software|cs\b|it\b|data science|ai\b/.test(program) ||
    hard.some((s) => /data structures|programming|algorithm|os\b|database/i.test(s));
  const isMed = /medic|mbbs|nursing|pharma|anatomy/i.test(program);

  if (isAccounting) {
    chips.push(
      "Explain partnership profit sharing with an example",
      "Walk me through adjusting entries for prepaid expenses",
      "How do I prepare a simple trial balance?",
      "Quiz me on debit vs credit",
    );
  } else if (isCs) {
    if (hard.some((s) => /data structures|algorithm/i.test(s))) {
      chips.push("Walk me through a linked list insertion");
    }
    if (hard.some((s) => /programming|code/i.test(s))) {
      chips.push("Explain recursion with a small example");
    }
    chips.push("Help me dry-run this algorithm step by step");
  } else if (isMed) {
    chips.push(
      "Explain the cardiac cycle simply",
      "Quiz me on basic anatomy terms",
    );
  }

  if (hard.some((s) => /calc|limit|math|algebra/i.test(s)) && !isAccounting) {
    chips.push("Explain limits with a graph");
    chips.push("Help me with a word problem in Math");
  }
  if (hard.some((s) => /organic|chem/i.test(s)) && !isAccounting) {
    chips.push("Quiz me on Organic Chemistry naming");
  }
  if (interests.some((i) => /cricket/i.test(i))) {
    chips.push("Explain averages using cricket scores");
  }

  // Never inject CS leftovers for non-CS profiles.
  if (!isCs) {
    for (let i = chips.length - 1; i >= 0; i--) {
      if (/linked list|recursion|algorithm|dry-run/i.test(chips[i]!)) {
        chips.splice(i, 1);
      }
    }
  }

  if (chips.length < 4) {
    chips.push(
      "Explain this like I'm new to it",
      "Give me a 5-minute practice quiz",
      "Show a diagram for this concept",
      "Help me check my homework photo",
    );
  }
  return [...new Set(chips)].slice(0, 4);
}

export default function AppHomePage() {
  const { profile, user } = useAuth();
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [activeVisual, setActiveVisual] = useState(false);
  const [activeGenerationId, setActiveGenerationId] = useState<
    string | undefined
  >();
  const [recent, setRecent] = useState<LessonSummary[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [composerSeed, setComposerSeed] = useState(0);

  const name =
    profile?.profile?.nickname ||
    profile?.displayName ||
    user?.displayName?.split(" ")[0] ||
    "friend";
  const greet = greetingLine(name);
  const chips = useMemo(() => suggestionChips(profile), [profile]);
  const focus = (profile?.learning?.misconceptions || [])
    .slice(0, 2)
    .map((m) => m.topic || m.description)
    .filter(Boolean);
  const streak = Number(
    (profile as { streak?: number } | null)?.streak ||
      (profile?.learning as { streak?: number } | undefined)?.streak ||
      0,
  );

  const loadRecent = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const res = await listLessons();
      setRecent((res.lessons || []).slice(0, 2));
    } catch {
      setRecent([]);
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  return (
    <PageShell wide className="py-6 sm:py-8 space-y-8">
      {!activeLessonId ? (
        <>
          <section className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                {greet.hello}
              </h1>
              {streak > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-chip)] bg-accent-soft px-2.5 py-1 text-xs font-semibold text-orange-800 dark:text-accent">
                  <Flame className="h-3.5 w-3.5" aria-hidden />
                  {streak}-day streak
                </span>
              ) : null}
            </div>
            <p className="text-sm text-foreground-muted">{greet.line}</p>
          </section>

          <QuestionComposer
            key={composerSeed}
            hero
            inlineLesson
            onLessonCreated={(payload) => {
              setActiveLessonId(payload.lessonId);
              setActiveVisual(Boolean(payload.visual));
              setActiveGenerationId(payload.generationId);
              void loadRecent();
            }}
          />

          <section className="space-y-2">
            <p className="text-sm font-medium text-foreground-muted">Try asking</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <Chip
                  key={c}
                  onClick={() => {
                    const params = new URLSearchParams({ q: c });
                    window.history.replaceState(null, "", `/app?${params}`);
                    setComposerSeed((n) => n + 1);
                    // seed via session for composer warmup-like
                    sessionStorage.setItem("classmate_ask_seed", c);
                    setComposerSeed((n) => n + 1);
                  }}
                >
                  {c}
                </Chip>
              ))}
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold">Continue where you left off</h2>
              <div className="mt-3 space-y-2">
                {loadingRecent ? (
                  <>
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </>
                ) : recent.length === 0 ? (
                  <p className="text-sm text-foreground-muted">
                    Your next lesson will show up here.
                  </p>
                ) : (
                  recent.map((l) => (
                    <Link
                      key={l.lessonId}
                      href={`/lesson/${l.lessonId}`}
                      className={cn(
                        "block rounded-[var(--radius-control)] border border-border px-3 py-2.5 hover:border-primary/40",
                      )}
                    >
                      <p className="text-sm font-medium line-clamp-1">
                        {l.title || l.topic || l.originalQuestion}
                      </p>
                      <p className="text-xs text-foreground-muted mt-0.5">
                        {l.subject}
                        {l.summary ? ` · ${l.summary.slice(0, 48)}` : ""}
                      </p>
                    </Link>
                  ))
                )}
              </div>
              <Link
                href="/learning"
                className="mt-3 inline-block text-sm font-medium text-primary"
              >
                Open My Learning →
              </Link>
            </section>

            <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold">Your teacher remembers 🧠</h2>
              <ul className="mt-3 space-y-2">
                {focus.length === 0 ? (
                  <li className="text-sm text-foreground-muted">
                    After a few lessons, I&apos;ll track your focus areas here.
                  </li>
                ) : (
                  focus.map((f) => (
                    <li
                      key={f}
                      className="rounded-[var(--radius-control)] bg-primary-soft/50 px-3 py-2 text-sm"
                    >
                      {f}
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <ButtonAskAnother
              onClick={() => {
                setActiveLessonId(null);
                setActiveVisual(false);
                setActiveGenerationId(undefined);
                setComposerSeed((n) => n + 1);
              }}
            />
            <Link
              href={`/lesson/${activeLessonId}${
                activeVisual
                  ? `?visual=1${
                      activeGenerationId ? `&gid=${activeGenerationId}` : ""
                    }`
                  : ""
              }`}
              className="text-sm font-medium text-primary"
            >
              Open full page
            </Link>
          </div>
          <InlineLessonLoader
            lessonId={activeLessonId}
            autoStartVisual={activeVisual}
            seedGenerationId={activeGenerationId}
          />
        </div>
      )}
    </PageShell>
  );
}

function ButtonAskAnother({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-sm font-medium text-foreground-muted hover:text-foreground"
    >
      ← Ask another
    </button>
  );
}
