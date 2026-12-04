"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageShell } from "@/components/app/PageShell";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { listWorksheets, type WorksheetSummary } from "@/lib/api/client";

export default function WorksheetsPage() {
  const [items, setItems] = useState<WorksheetSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void listWorksheets()
      .then((res) => setItems(res || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PageShell wide className="py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold">
            Worksheets
          </h1>
          <p className="text-sm text-foreground-muted mt-1">
            Scanned pages with per-question progress.
          </p>
        </div>
        <Link href="/app">
          <Button variant="secondary">Scan from Home</Button>
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-border px-6 py-14 text-center">
          <p className="text-3xl" aria-hidden>
            📝
          </p>
          <h2 className="mt-3 font-display text-xl font-semibold">
            No worksheets yet
          </h2>
          <p className="mt-2 text-sm text-foreground-muted">
            Upload a full page on Home and choose &quot;Full worksheet&quot;.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((w) => {
            const total = w.questions?.length || 0;
            const done = (w.questions || []).filter(
              (q) => q.status === "completed",
            ).length;
            return (
              <li key={w.worksheetId}>
                <Link
                  href={`/worksheet/${w.worksheetId}`}
                  className="flex items-center justify-between gap-4 rounded-[var(--radius-card)] border border-border bg-surface px-4 py-4 hover:border-primary/40"
                >
                  <div>
                    <p className="font-medium">
                      {w.title || w.subject || "Worksheet"}
                    </p>
                    <p className="text-sm text-foreground-muted mt-0.5">
                      {done}/{total || "?"} solved
                      {w.subject ? ` · ${w.subject}` : ""}
                    </p>
                  </div>
                  <div className="h-2 w-24 rounded-full bg-border overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{
                        width: `${total ? Math.round((done / total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}
