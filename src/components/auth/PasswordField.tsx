"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function passwordStrength(password: string): {
  score: number;
  label: string;
} {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (password.length >= 12) score += 1;
  const labels = ["Too weak", "Weak", "Okay", "Good", "Strong", "Excellent"];
  return { score, label: labels[Math.min(score, labels.length - 1)]! };
}

export function PasswordField({
  label = "Password",
  value,
  onChange,
  error,
  autoComplete = "new-password",
  showStrength = false,
  ...props
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete?: string;
  showStrength?: boolean;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
>) {
  const [visible, setVisible] = useState(false);
  const strength = useMemo(() => passwordStrength(value), [value]);

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-foreground-muted">
        {label}
      </label>
      <div className="relative">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className={cn(
            "flex h-11 min-h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3.5 pr-11 text-sm shadow-sm",
            "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
            error && "border-danger",
          )}
          aria-invalid={error ? true : undefined}
          {...props}
        />
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-foreground-muted hover:bg-background"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {showStrength && value ? (
        <div className="space-y-1">
          <div className="flex gap-1">
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  i < strength.score
                    ? strength.score <= 2
                      ? "bg-danger"
                      : strength.score === 3
                        ? "bg-warning"
                        : "bg-success"
                    : "bg-border",
                )}
              />
            ))}
          </div>
          <p className="text-xs text-foreground-muted">{strength.label}</p>
        </div>
      ) : null}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
