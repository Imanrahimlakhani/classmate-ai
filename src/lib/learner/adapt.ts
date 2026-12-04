import type { LearnerProfile } from "@/lib/learner/types";

function bumpLevel(level: string, direction: 1 | -1): string {
  const match = level.match(/(\d+)/);
  if (!match) return level;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return level;
  const next = Math.max(1, Math.min(12, n + direction));
  return level.replace(String(n), String(next));
}

/** Update levels/gaps after a lesson mastery check. */
export function adaptLearnerAfterCheck(
  profile: LearnerProfile,
  input: {
    subject: string;
    conceptFocus?: string;
    isCorrect: boolean;
    recentCorrectStreak: number;
  },
): LearnerProfile {
  const subject = input.subject || "General";
  const levels = { ...(profile.levels || {}) };
  const current =
    levels[subject] ||
    (profile.grade.includes("Class")
      ? profile.grade.replace("Class", "Grade")
      : profile.grade);

  let gaps = [...(profile.gaps || [])];
  let strengths = [...(profile.strengths || [])];
  const focus = (input.conceptFocus || "").trim();

  if (input.isCorrect) {
    if (focus) {
      gaps = gaps.filter((g) => !g.toLowerCase().includes(focus.toLowerCase()));
      if (!strengths.some((s) => s.toLowerCase().includes(focus.toLowerCase()))) {
        strengths = [`${subject}: ${focus}`, ...strengths].slice(0, 12);
      }
    }
    if (input.recentCorrectStreak >= 2) {
      levels[subject] = bumpLevel(current, 1);
    } else if (!levels[subject]) {
      levels[subject] = current;
    }
  } else {
    if (focus) {
      const gap = `${subject}: ${focus}`;
      if (!gaps.some((g) => g.toLowerCase() === gap.toLowerCase())) {
        gaps = [gap, ...gaps].slice(0, 12);
      }
    }
    levels[subject] = bumpLevel(current, -1);
  }

  return {
    ...profile,
    levels,
    gaps,
    strengths,
    updatedAt: new Date().toISOString(),
  };
}
