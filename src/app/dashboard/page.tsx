"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Coins, LogOut, Settings, User } from "lucide-react";
import {
  listLessons,
  listWorksheets,
  type LessonSummary,
  type WorksheetSummary,
} from "@/lib/api/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthGate } from "@/components/auth/AuthGate";
import { Logo } from "@/components/brand/Logo";
import { QuestionComposer } from "@/components/question/QuestionComposer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";

export default function DashboardPage() {
  const { profile, credits, signOut, user } = useAuth();
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [worksheets, setWorksheets] = useState<WorksheetSummary[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const loadLessons = useCallback(async () => {
    setLoadingLessons(true);
    try {
      const [lessonRes, sheetRes] = await Promise.all([
        listLessons(),
        listWorksheets().catch(() => [] as WorksheetSummary[]),
      ]);
      setLessons(lessonRes.lessons ?? []);
      setWorksheets(sheetRes ?? []);
    } catch {
      setLessons([]);
      setWorksheets([]);
    } finally {
      setLoadingLessons(false);
    }
  }, []);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  useEffect(() => {
    function onFocus() {
      void loadLessons();
    }
    function onVisibility() {
      if (document.visibilityState === "visible") onFocus();
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadLessons]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, []);

  const learner = profile?.profile;
  const nameCandidates = [
    learner?.nickname,
    learner?.name,
    profile?.displayName,
    user?.displayName,
    user?.email?.split("@")[0],
  ];
  const name =
    nameCandidates
      .map((v) => v?.trim())
      .find((v) => v && !v.includes("@")) || "Learner";
  const workingOn = learner?.gaps?.[0];
  const levelEntries = Object.entries(learner?.levels || {}).slice(0, 4);

  return (
    <AuthGate>
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-surface sticky top-0 z-20">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Logo href="/dashboard" size="sm" />
            <div className="flex items-center gap-3">
              <Link href="/credits" aria-label="Manage credits">
                <Badge variant="default" className="gap-1.5 py-1 px-3 hover:opacity-90">
                  <Coins className="h-3.5 w-3.5" aria-hidden />
                  {credits} credits
                </Badge>
              </Link>
              <div className="relative" ref={menuRef}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <User className="h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {name}
                  </span>
                </Button>
                {menuOpen ? (
                  <ProfileMenu
                    onSettings={() => {
                      setMenuOpen(false);
                      router.push("/settings");
                    }}
                    onCredits={() => {
                      setMenuOpen(false);
                      router.push("/credits");
                    }}
                    onLogout={async () => {
                      setMenuOpen(false);
                      await signOut();
                      router.push("/login");
                    }}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-10 pb-16">
          <section>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold">
              Welcome back, {name}
            </h1>
            <p className="mt-1 text-foreground-muted">
              Ask anything — we&apos;ll break it down step by step.
            </p>
            {learner?.onboardingCompleted ? (
              <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50/80 px-4 py-3">
                <p className="text-sm font-medium text-sky-900">
                  Your teacher knows you 👋
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {levelEntries.map(([subject, level]) => (
                    <Badge key={subject} variant="neutral">
                      {subject}: {level}
                    </Badge>
                  ))}
                  {workingOn ? (
                    <Badge variant="default">Working on: {workingOn}</Badge>
                  ) : null}
                </div>
                <Link
                  href="/onboarding?edit=1"
                  className="mt-2 inline-block text-xs font-medium text-sky-700 hover:underline"
                >
                  Update my profile
                </Link>
              </div>
            ) : null}
            <Card className="mt-6">
              <CardContent className="pt-6">
                <QuestionComposer onLessonCreated={() => void loadLessons()} />
              </CardContent>
            </Card>
          </section>

          {worksheets.length > 0 ? (
            <section>
              <CardHeader className="px-0 pt-0">
                <CardTitle>Scanned worksheets</CardTitle>
              </CardHeader>
              <ul className="space-y-2" aria-label="Scanned worksheets">
                {worksheets.slice(0, 5).map((sheet) => {
                  const done = sheet.questions.filter(
                    (q) => q.status === "completed",
                  ).length;
                  return (
                    <li key={sheet.worksheetId}>
                      <Link
                        href={`/worksheet/${sheet.worksheetId}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 hover:border-primary/30 hover:bg-primary-soft/30 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{sheet.title}</p>
                          <p className="text-xs text-foreground-muted mt-0.5">
                            {sheet.subject} · {done}/{sheet.questions.length}{" "}
                            done
                          </p>
                        </div>
                        <ChevronRight
                          className="h-5 w-5 shrink-0 text-foreground-muted"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section>
            <CardHeader className="px-0 pt-0">
              <CardTitle>Recent lessons</CardTitle>
            </CardHeader>
            {loadingLessons ? (
              <Spinner className="py-8" label="Loading lessons" />
            ) : lessons.length === 0 ? (
              <p className="text-sm text-foreground-muted">
                Your lessons will appear here after you send a question.
              </p>
            ) : (
              <ul className="space-y-2" aria-label="Recent lessons">
                {lessons.map((lesson) => (
                  <li key={lesson.lessonId}>
                    <Link
                      href={`/lesson/${lesson.lessonId}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 hover:border-primary/30 hover:bg-primary-soft/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate text-foreground">
                          {lesson.originalQuestion}
                        </p>
                        <p className="text-xs text-foreground-muted mt-0.5">
                          {lesson.subject} · {lesson.topic}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0 text-foreground-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
    </AuthGate>
  );
}

function ProfileMenu({
  onSettings,
  onCredits,
  onLogout,
}: {
  onSettings: () => void;
  onCredits: () => void;
  onLogout: () => void;
}) {
  return (
    <div
      className="absolute right-0 mt-2 w-44 rounded-2xl border border-border bg-surface py-1 card-shadow z-30"
      role="menu"
    >
      <Link
        href="/credits"
        className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-background"
        role="menuitem"
        onClick={onCredits}
      >
        <Coins className="h-4 w-4" aria-hidden />
        Add credits
      </Link>
      <Link
        href="/settings"
        className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-background"
        role="menuitem"
        onClick={onSettings}
      >
        <Settings className="h-4 w-4" aria-hidden />
        Settings
      </Link>
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
        role="menuitem"
        onClick={onLogout}
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Log out
      </button>
    </div>
  );
}