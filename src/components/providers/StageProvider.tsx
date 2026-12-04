"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  inferLearnerStage,
  type LearnerStage,
} from "@/lib/learner/stage";

const STORAGE_KEY = "classmate_stage";
const THEME_KEY = "classmate_theme";

export function applyLearnerStage(stage: LearnerStage) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-stage", stage);
  try {
    window.localStorage.setItem(STORAGE_KEY, stage);
  } catch {
    // ignore
  }
}

export function applyTheme(theme: "light" | "dark" | "system") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  root.classList.toggle("dark", dark);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

/** Syncs data-stage + dark class from profile / localStorage. */
export function StageProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();

  useEffect(() => {
    const savedTheme =
      (typeof window !== "undefined" &&
        (window.localStorage.getItem(THEME_KEY) as
          | "light"
          | "dark"
          | "system"
          | null)) ||
      "system";
    applyTheme(savedTheme);

    const stage = inferLearnerStage(profile?.profile);
    applyLearnerStage(stage);

    const root = document.documentElement;
    const a11y = profile?.profile?.accessibility;
    root.classList.toggle(
      "text-lg",
      Boolean(a11y?.biggerText || a11y?.largeText),
    );
    root.dataset.dyslexia = a11y?.dyslexiaFriendly ? "1" : "0";
    root.dataset.contrast = a11y?.highContrast ? "high" : "normal";
  }, [profile?.profile]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const theme =
        (window.localStorage.getItem(THEME_KEY) as
          | "light"
          | "dark"
          | "system"
          | null) || "system";
      if (theme === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return <>{children}</>;
}
