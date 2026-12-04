"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Compass,
  Film,
  LayoutGrid,
  List,
  MoreHorizontal,
  Search,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/app/PageShell";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  deleteLesson,
  listLessons,
  patchLesson,
  restoreLesson,
  type LessonSummary,
} from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
import { CheckCircle2 } from "lucide-react";

type Tab = "all" | "in_progress" | "mastered" | "needs_review" | "saved";
type Sort = "recent" | "az" | "needs";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "all", label: "All" },
  { id: "in_progress", label: "In progress" },
  { id: "mastered", label: "Mastered" },
  { id: "needs_review", label: "Needs review" },
  { id: "saved", label: "Saved ⭐" },
];

function LearningPageInner() {
  const searchParams = useSearchParams();
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [tab, setTab] = useState<Tab>("all");
  const [subject, setSubject] = useState("all");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [menuId, setMenuId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listLessons();
      setLessons(res.lessons || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load lessons");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const subjects = useMemo(
    () =>
      ["all", ...new Set(lessons.map((l) => l.subject).filter(Boolean))].sort(),
    [lessons],
  );

  const filtered = useMemo(() => {
    let list = [...lessons];
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((l) =>
        [l.title, l.topic, l.subject, l.summary, l.originalQuestion]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
    if (tab === "saved") list = list.filter((l) => l.saved);
    else if (tab !== "all") list = list.filter((l) => l.status === tab);
    if (subject !== "all") list = list.filter((l) => l.subject === subject);
    if (type !== "all") list = list.filter((l) => l.mode === type);
    if (sort === "az") {
      list.sort((a, b) =>
        (a.title || a.topic || "").localeCompare(b.title || b.topic || ""),
      );
    } else if (sort === "needs") {
      list.sort((a, b) => {
        const score = (x: LessonSummary) =>
          x.status === "needs_review" ? 0 : x.status === "in_progress" ? 1 : 2;
        return score(a) - score(b);
      });
    } else {
      list.sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      );
    }
    return list;
  }, [lessons, query, tab, subject, type, sort]);

  const grouped = useMemo(() => {
    if (view !== "list") return null;
    const today = new Date();
    const startToday = new Date(today);
    startToday.setHours(0, 0, 0, 0);
    const weekAgo = new Date(startToday);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const buckets: Record<string, LessonSummary[]> = {
      Today: [],
      "This week": [],
      Earlier: [],
    };
    for (const l of filtered) {
      const d = new Date(l.createdAt);
      if (d >= startToday) buckets.Today!.push(l);
      else if (d >= weekAgo) buckets["This week"]!.push(l);
      else buckets.Earlier!.push(l);
    }
    return buckets;
  }, [filtered, view]);

  async function toggleSaved(lesson: LessonSummary) {
    const next = !lesson.saved;
    setLessons((prev) =>
      prev.map((l) =>
        l.lessonId === lesson.lessonId ? { ...l, saved: next } : l,
      ),
    );
    try {
      await patchLesson(lesson.lessonId, { saved: next });
    } catch {
      toast.error("Could not update saved state");
      void load();
    }
  }

  async function renameLesson(lesson: LessonSummary) {
    const title = window.prompt("Rename lesson", lesson.title || lesson.topic);
    if (!title?.trim()) return;
    setLessons((prev) =>
      prev.map((l) =>
        l.lessonId === lesson.lessonId ? { ...l, title: title.trim() } : l,
      ),
    );
    try {
      await patchLesson(lesson.lessonId, { title: title.trim() });
      toast.success("Renamed");
    } catch {
      toast.error("Could not rename");
      void load();
    }
  }

  async function removeLesson(lesson: LessonSummary) {
    if (!window.confirm("Delete this lesson? You can undo for a moment.")) return;
    const snapshot = { ...lesson } as unknown as Record<string, unknown>;
    setLessons((prev) => prev.filter((l) => l.lessonId !== lesson.lessonId));
    try {
      const res = await deleteLesson(lesson.lessonId);
      const deleted = res.deleted || snapshot;
      toast.success("Lesson deleted", {
        action: {
          label: "Undo",
          onClick: () => {
            void (async () => {
              try {
                await restoreLesson(deleted);
                toast.success("Restored");
                void load();
              } catch {
                toast.error("Could not restore");
              }
            })();
          },
        },
      });
    } catch {
      toast.error("Could not delete");
      void load();
    }
  }

  return (
    <PageShell wide className="py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold">
            My Learning
          </h1>
          <p className="text-sm text-foreground-muted mt-1">
            Every lesson, guide, and visual in one place.
          </p>
        </div>
        <Link href="/app">
          <Button>Ask something new</Button>
        </Link>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons…"
            className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface pl-10 pr-3 text-sm"
          />
        </div>
        <select
          className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Subject filter"
        >
          {subjects.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All subjects" : s}
            </option>
          ))}
        </select>
        <select
          className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm"
          value={type}
          onChange={(e) => setType(e.target.value)}
          aria-label="Type filter"
        >
          <option value="all">All types</option>
          <option value="explain">Lessons</option>
          <option value="answer">Tell answer</option>
          <option value="guide">Guided problems</option>
          <option value="visual">Visual lessons</option>
        </select>
        <select
          className="h-11 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Sort"
        >
          <option value="recent">Recent</option>
          <option value="az">A–Z</option>
          <option value="needs">Needs review first</option>
        </select>
        <div className="flex rounded-[var(--radius-control)] border border-border p-0.5">
          <button
            type="button"
            className={cn(
              "rounded-[10px] p-2",
              view === "grid" && "bg-primary-soft text-primary",
            )}
            onClick={() => setView("grid")}
            aria-label="Grid view"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={cn(
              "rounded-[10px] p-2",
              view === "list" && "bg-primary-soft text-primary",
            )}
            onClick={() => setView("list")}
            aria-label="List view"
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Chip
            key={t.id}
            selected={tab === t.id}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Chip>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyLearning />
      ) : view === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((lesson) => (
            <LessonCard
              key={lesson.lessonId}
              lesson={lesson}
              menuOpen={menuId === lesson.lessonId}
              onMenu={() =>
                setMenuId((id) =>
                  id === lesson.lessonId ? null : lesson.lessonId,
                )
              }
              onToggleSaved={() => void toggleSaved(lesson)}
              onRename={() => void renameLesson(lesson)}
              onDelete={() => void removeLesson(lesson)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped || {}).map(([label, items]) =>
            items.length === 0 ? null : (
              <section key={label}>
                <h2 className="text-sm font-semibold text-foreground-muted mb-2">
                  {label}
                </h2>
                <div className="space-y-2">
                  {items.map((lesson) => (
                    <LessonCard
                      key={lesson.lessonId}
                      lesson={lesson}
                      compact
                      menuOpen={menuId === lesson.lessonId}
                      onMenu={() =>
                        setMenuId((id) =>
                          id === lesson.lessonId ? null : lesson.lessonId,
                        )
                      }
                      onToggleSaved={() => void toggleSaved(lesson)}
                      onRename={() => void renameLesson(lesson)}
                      onDelete={() => void removeLesson(lesson)}
                    />
                  ))}
                </div>
              </section>
            ),
          )}
        </div>
      )}
    </PageShell>
  );
}

function LessonCard({
  lesson,
  compact,
  menuOpen,
  onMenu,
  onToggleSaved,
  onRename,
  onDelete,
}: {
  lesson: LessonSummary;
  compact?: boolean;
  menuOpen: boolean;
  onMenu: () => void;
  onToggleSaved: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const modeIcon =
    lesson.mode === "visual" ? (
      <Film className="h-3.5 w-3.5" />
    ) : lesson.mode === "answer" ? (
      <span className="text-[10px] font-semibold">Ans</span>
    ) : lesson.mode === "guide" ? (
      <Compass className="h-3.5 w-3.5" />
    ) : null;

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface",
        compact ? "flex items-center gap-3 p-3" : "p-0",
      )}
    >
      {!compact ? (
        <div
          className="h-1.5 w-full"
          style={{ background: subjectColor(lesson.subject) }}
        />
      ) : (
        <span
          className="h-10 w-1.5 rounded-full shrink-0"
          style={{ background: subjectColor(lesson.subject) }}
        />
      )}
      <div className={cn("flex-1", !compact && "p-4 pt-3")}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-foreground-muted">
                {lesson.subject}
              </p>
              {modeIcon}
              {lesson.verified ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="Verified" />
              ) : null}
            </div>
            <h3 className="mt-1 font-semibold line-clamp-2">
              {lesson.title || lesson.topic || lesson.originalQuestion}
            </h3>
            {!compact && lesson.summary ? (
              <p className="mt-1 text-sm text-foreground-muted line-clamp-2">
                {lesson.summary}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-foreground-muted">
              {formatDate(lesson.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <ProgressRing
              value={Math.round((lesson.masteryScore ?? 0.45) * 100)}
              size={40}
            />
            <button
              type="button"
              className="p-1.5 rounded-[10px] hover:bg-background"
              onClick={onToggleSaved}
              aria-label="Save"
            >
              <Star
                className={cn(
                  "h-4 w-4",
                  lesson.saved
                    ? "fill-warning text-warning"
                    : "text-foreground-muted",
                )}
              />
            </button>
            <div className="relative">
              <button
                type="button"
                className="p-1.5 rounded-[10px] hover:bg-background"
                onClick={onMenu}
                aria-label="More"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen ? (
                <div className="absolute right-0 z-10 mt-1 w-40 rounded-[12px] border border-border bg-surface p-1 shadow-[var(--shadow-card)]">
                  <MenuBtn label="Rename" onClick={onRename} />
                  <MenuBtn
                    label="Share"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `${window.location.origin}/lesson/${lesson.lessonId}`,
                      );
                      toast.success("Link copied");
                    }}
                  />
                  <MenuBtn label="Delete" danger onClick={onDelete} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <div className="mt-3">
          <Link href={`/lesson/${lesson.lessonId}`}>
            <Button size="sm" variant="secondary">
              {lesson.status === "mastered" ? "Review" : "Continue"}
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}

function MenuBtn({
  label,
  onClick,
  danger,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "w-full rounded-[10px] px-3 py-2 text-left text-sm",
        danger ? "text-danger hover:bg-danger-soft" : "hover:bg-background",
      )}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function EmptyLearning() {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
      <p className="text-4xl" aria-hidden>
        📚
      </p>
      <h2 className="mt-3 font-display text-xl font-semibold">
        Your learning journey starts here
      </h2>
      <p className="mt-2 text-sm text-foreground-muted max-w-md mx-auto">
        Ask your first question and Miss Ayesha will keep every lesson ready for
        review.
      </p>
      <Link href="/app" className="inline-block mt-5">
        <Button>Ask your first question</Button>
      </Link>
    </div>
  );
}

function subjectColor(subject: string): string {
  const key = subject.toLowerCase();
  if (key.includes("math") || key.includes("calc")) return "#4f46e5";
  if (key.includes("phys")) return "#0ea5e9";
  if (key.includes("chem")) return "#16a34a";
  if (key.includes("bio") || key.includes("anat")) return "#f59e0b";
  if (key.includes("eng") || key.includes("program") || key.includes("data"))
    return "#ff7a59";
  return "#64748b";
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export default function LearningPage() {
  return (
    <Suspense fallback={<AuthLoadingSkeleton label="Loading My Learning" />}>
      <LearningPageInner />
    </Suspense>
  );
}
