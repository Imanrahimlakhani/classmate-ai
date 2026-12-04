"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  searchable = false,
  disabled,
  className,
  label,
}: {
  value?: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <span className="block text-sm font-medium text-foreground-muted">
          {label}
        </span>
      ) : null}
      <SelectPrimitive.Root
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          className={cn(
            "flex h-11 min-h-11 w-full items-center justify-between rounded-[var(--radius-control)] border border-border bg-surface px-3.5 text-sm shadow-sm",
            "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
            "disabled:opacity-50",
          )}
          aria-label={label || placeholder}
        >
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon>
            <ChevronDown className="h-4 w-4 text-foreground-muted" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            className="z-50 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow-card)]"
            position="popper"
            sideOffset={6}
          >
            {searchable ? (
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <Search className="h-4 w-4 text-foreground-muted" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search…"
                  className="h-9 w-full bg-transparent text-sm outline-none"
                  aria-label="Search options"
                />
              </div>
            ) : null}
            <SelectPrimitive.Viewport className="max-h-64 p-1 min-w-[var(--radix-select-trigger-width)]">
              {filtered.map((opt) => (
                <SelectPrimitive.Item
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className={cn(
                    "relative flex cursor-pointer select-none items-center rounded-[10px] py-2.5 pl-8 pr-3 text-sm outline-none",
                    "data-[highlighted]:bg-primary-soft data-[highlighted]:text-primary",
                    "data-[disabled]:opacity-40",
                  )}
                >
                  <span className="absolute left-2 inline-flex w-4">
                    <SelectPrimitive.ItemIndicator>
                      <Check className="h-4 w-4" />
                    </SelectPrimitive.ItemIndicator>
                  </span>
                  <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
              {!filtered.length ? (
                <p className="px-3 py-2 text-sm text-foreground-muted">No matches</p>
              ) : null}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}
