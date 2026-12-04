"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export function SearchCombobox({
  label,
  value,
  options,
  onChange,
  placeholder = "Search…",
  allowCustom = true,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (next: string) => void;
  placeholder?: string;
  allowCustom?: boolean;
}) {
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 12);
    return options.filter((o) => o.toLowerCase().includes(q)).slice(0, 12);
  }, [options, query]);

  function commit(next: string) {
    onChange(next);
    setQuery(next);
    setOpen(false);
  }

  return (
    <div className="space-y-1.5 relative">
      <label className="block text-sm font-medium text-foreground-muted">
        {label}
      </label>
      <input
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (allowCustom) onChange(e.target.value);
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120);
        }}
        className={cn(
          "flex h-11 min-h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3.5 text-sm shadow-sm",
          "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
        )}
      />
      {open && filtered.length > 0 ? (
        <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-[var(--radius-control)] border border-border bg-surface shadow-[var(--shadow-card)]">
          {filtered.map((opt) => (
            <li key={opt}>
              <button
                type="button"
                className={cn(
                  "w-full px-3 py-2.5 text-left text-sm hover:bg-primary-soft/60",
                  opt === value && "bg-primary-soft text-primary font-medium",
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(opt)}
              >
                {opt}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
