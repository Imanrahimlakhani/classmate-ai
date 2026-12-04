"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Flame } from "lucide-react";
import { PageShell } from "@/components/app/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/components/providers/AuthProvider";
import { listLessons, type LessonSummary } from "@/lib/api/client";

function lastNDays(n: number): string[] {
  const days: string[] = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    days.push(x.toISOString().slice(0, 10));
  }
  return days;
}

export default function ProgressPage() {
  const { profile } = useAuth();
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void listLessons()
      .then((res) => setLessons(res.lessons || []))
      .catch(() => setLessons([]))
      .finally(() => setLoading(false));
  }, []);

  const days = lastNDays(28);
  const heat = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const day of days) counts[day] = 0;
    for (const l of lessons) {
      const day = String(l.createdAt || "").slice(0, 10);
      if (day in counts) counts[day]! += 1;
    }
    return days.map((day) => ({ day, count: counts[day] || 0 }));
  }, [lessons, days]);

  const subjectBars = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of lessons) {
      const s = l.subject || "General";
      map[s] = (map[s] || 0) + (l.masteryScore ?? 0.5);
    }
    return Object.entries(map)
      .map(([subject, total]) => ({
        subject,
        level: Math.round((total / Math.max(1, lessons.filter((l) => l.subject === subject).length)) * 12),
      }))
      .slice(0, 6);
  }, [lessons]);

  const mastered = profile?.learning?.mastered || [];
  const misconceptions = profile?.learning?.misconceptions || [];
  const streak = lessons.filter((l) => {
    const day = String(l.createdAt).slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return day === today || day === y.toISOString().slice(0, 10);
  }).length;

  return (
    <PageShell wide className="py-6 sm:py-8 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold">
          Progress
        </h1>
        <p className="text-sm text-foreground-muted mt-1">
          Small wins add up — look how far you&apos;ve come.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="Activity streak"
              value={`${Math.max(streak, 0)}`}
              hint="Recent active days"
              icon={<Flame className="h-4 w-4 text-accent" />}
            />
            <Stat
              label="Topics mastered"
              value={`${mastered.length}`}
              hint="From your learning memory"
            />
            <Stat
              label="Lessons this month"
              value={`${lessons.length}`}
              hint="Saved in My Learning"
            />
          </div>

          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:p-5">
            <h2 className="font-semibold">Weekly activity</h2>
            <p className="text-xs text-foreground-muted mt-1 mb-4">
              Last 4 weeks — darker means more lessons.
            </p>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {heat.map((cell) => (
                <div
                  key={cell.day}
                  title={`${cell.day}: ${cell.count}`}
                  className="aspect-square rounded-[6px]"
                  style={{
                    background:
                      cell.count === 0
                        ? "var(--border)"
                        : `color-mix(in srgb, var(--primary) ${Math.min(100, 25 + cell.count * 25)}%, transparent)`,
                  }}
                />
              ))}
            </div>
          </section>

          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:p-5">
            <h2 className="font-semibold">Level by subject</h2>
            <p className="text-xs text-foreground-muted mt-1 mb-4">
              Approximate grade / semester feel from recent work.
            </p>
            {subjectBars.length === 0 ? (
              <p className="text-sm text-foreground-muted">
                Ask a few questions and levels will appear here.
              </p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectBars}>
                    <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                    <YAxis hide domain={[0, 12]} />
                    <Tooltip
                      formatter={(v) => [`≈ Grade ${v}`, "Level"]}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid var(--border)",
                      }}
                    />
                    <Bar dataKey="level" fill="var(--primary)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <ul className="mt-3 space-y-2">
              {Object.entries(profile?.profile?.levels || {})
                .slice(0, 5)
                .map(([s, lvl]) => (
                  <li key={s} className="text-sm">
                    <span className="font-medium">{s}</span>
                    <span className="text-foreground-muted"> · ≈ {lvl}</span>
                  </li>
                ))}
            </ul>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
              <h2 className="font-semibold">Working on</h2>
              <ul className="mt-3 space-y-2">
                {misconceptions.length === 0 ? (
                  <li className="text-sm text-foreground-muted">
                    No stuck spots tracked yet — that&apos;s okay.
                  </li>
                ) : (
                  misconceptions.slice(0, 4).map((m) => (
                    <li
                      key={`${m.topic}-${m.type}`}
                      className="rounded-[var(--radius-control)] bg-warning-soft/60 px-3 py-2 text-sm"
                    >
                      {m.description || m.topic}
                    </li>
                  ))
                )}
              </ul>
            </section>
            <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
              <h2 className="font-semibold">Recent wins</h2>
              <ul className="mt-3 space-y-2">
                {mastered.length === 0 ? (
                  <li className="text-sm text-foreground-muted">
                    Master a check question and it will show here.
                  </li>
                ) : (
                  mastered.slice(0, 4).map((m) => (
                    <li
                      key={`${m.topic}-${m.at}`}
                      className="rounded-[var(--radius-control)] bg-success-soft px-3 py-2 text-sm"
                    >
                      {m.topic} <span className="text-foreground-muted">({m.subject})</span>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>
        </>
      )}
    </PageShell>
  );
}

function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <div className="flex items-center gap-2 text-sm text-foreground-muted">
        {icon}
        {label}
      </div>
      <p className="mt-2 font-display text-3xl font-semibold">{value}</p>
      <p className="text-xs text-foreground-muted mt-1">{hint}</p>
    </div>
  );
}
