"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { listLessons, type LessonSummary } from "@/lib/api/client";
import { Dialog, DialogContent } from "@/components/ui/Dialog";

export function CommandSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void listLessons()
      .then((res) => setLessons(res.lessons || []))
      .catch(() => setLessons([]))
      .finally(() => setLoading(false));
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lessons.slice(0, 8);
    return lessons
      .filter((l) => {
        const hay = [
          l.title,
          l.topic,
          l.subject,
          l.originalQuestion,
          l.summary,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [lessons, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 overflow-hidden max-w-lg" title="Search">
        <div className="flex items-center gap-2 border-b border-border px-3 -mt-2">
          <Search className="h-4 w-4 text-foreground-muted" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons, subjects…"
            className="h-12 flex-1 bg-transparent text-sm outline-none"
          />
        </div>
        <ul className="max-h-80 overflow-auto p-2">
          {loading ? (
            <li className="px-3 py-4 text-sm text-foreground-muted">Loading…</li>
          ) : filtered.length === 0 ? (
            <li className="px-3 py-4 text-sm text-foreground-muted">
              No matches. Try another word.
            </li>
          ) : (
            filtered.map((l) => (
              <li key={l.lessonId}>
                <button
                  type="button"
                  className="w-full rounded-[10px] px-3 py-2.5 text-left hover:bg-background"
                  onClick={() => {
                    onOpenChange(false);
                    router.push(`/lesson/${l.lessonId}`);
                  }}
                >
                  <span className="block text-sm font-medium">
                    {l.title || l.topic || l.originalQuestion}
                  </span>
                  <span className="block text-xs text-foreground-muted">
                    {l.subject}
                    {l.summary ? ` · ${l.summary.slice(0, 60)}` : ""}
                  </span>
                </button>
              </li>
            ))
          )}
          <li>
            <button
              type="button"
              className="w-full rounded-[10px] px-3 py-2.5 text-left text-sm text-primary hover:bg-primary-soft"
              onClick={() => {
                onOpenChange(false);
                router.push(`/learning?q=${encodeURIComponent(query)}`);
              }}
            >
              Browse all in My Learning →
            </button>
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
