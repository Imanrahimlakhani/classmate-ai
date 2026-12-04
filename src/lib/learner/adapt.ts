import type {
  LearnerLearning,
  LearnerProfile,
  StoredMisconception,
} from "@/lib/learner/types";
import {
  emptyLearnerLearning,
  formatGradeLevel,
  gradeNumberFromLabel,
} from "@/lib/learner/types";

function numericLevel(profile: LearnerProfile, subject: string): number {
  if (profile.numericLevels?.[subject] != null) {
    return Number(profile.numericLevels[subject]);
  }
  const labeled = profile.levels?.[subject];
  if (labeled) return gradeNumberFromLabel(labeled);
  return gradeNumberFromLabel(profile.grade);
}

function clampToGrade(profile: LearnerProfile, value: number): number {
  const base = gradeNumberFromLabel(profile.grade);
  return Math.max(base - 3, Math.min(base + 3, value));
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
  const numericLevels = { ...(profile.numericLevels || {}) };
  let n = numericLevel(profile, subject);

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
      n = clampToGrade(profile, n + 0.25);
    }
  } else {
    if (focus) {
      const gap = `${subject}: ${focus}`;
      if (!gaps.some((g) => g.toLowerCase() === gap.toLowerCase())) {
        gaps = [gap, ...gaps].slice(0, 12);
      }
    }
    n = clampToGrade(profile, n - 0.25);
  }

  numericLevels[subject] = n;
  levels[subject] = formatGradeLevel(n);

  return {
    ...profile,
    levels,
    numericLevels,
    gaps,
    strengths,
    updatedAt: new Date().toISOString(),
  };
}

export function recordMisconception(
  learning: LearnerLearning,
  input: {
    topic: string;
    type: string;
    description: string;
  },
): { learning: LearnerLearning; repeatCount: number } {
  const list = [...(learning.misconceptions || [])];
  const idx = list.findIndex(
    (m) =>
      m.type === input.type &&
      m.topic.toLowerCase() === input.topic.toLowerCase(),
  );
  let repeatCount = 1;
  if (idx >= 0) {
    const prev = list[idx]!;
    repeatCount = (prev.count || 1) + 1;
    list[idx] = {
      ...prev,
      description: input.description || prev.description,
      count: repeatCount,
      lastSeen: new Date().toISOString(),
    };
  } else {
    const next: StoredMisconception = {
      topic: input.topic,
      type: input.type,
      description: input.description,
      count: 1,
      lastSeen: new Date().toISOString(),
    };
    list.unshift(next);
  }
  return {
    learning: {
      ...learning,
      misconceptions: list.slice(0, 20),
      updatedAt: new Date().toISOString(),
    },
    repeatCount,
  };
}

export function markTopicMastered(
  profile: LearnerProfile,
  learning: LearnerLearning,
  input: { topic: string; subject: string },
): { profile: LearnerProfile; learning: LearnerLearning } {
  const mastered = [
    {
      topic: input.topic,
      subject: input.subject,
      at: new Date().toISOString(),
    },
    ...(learning.mastered || []).filter(
      (m) => m.topic.toLowerCase() !== input.topic.toLowerCase(),
    ),
  ].slice(0, 20);

  const subject = input.subject || "General";
  const numericLevels = { ...(profile.numericLevels || {}) };
  let n = numericLevel(profile, subject);
  n = clampToGrade(profile, n + 0.25);
  numericLevels[subject] = n;
  const levels = {
    ...(profile.levels || {}),
    [subject]: formatGradeLevel(n),
  };

  return {
    profile: {
      ...profile,
      levels,
      numericLevels,
      updatedAt: new Date().toISOString(),
    },
    learning: {
      ...emptyLearnerLearning(learning),
      mastered,
      recentTopics: [input.topic, ...(learning.recentTopics || [])]
        .filter((t, i, arr) => arr.indexOf(t) === i)
        .slice(0, 12),
      updatedAt: new Date().toISOString(),
    },
  };
}

export function rememberStyleTried(
  learning: LearnerLearning,
  topic: string,
  style: string,
): LearnerLearning {
  const key = topic || "general";
  const prev = learning.stylesTriedPerTopic?.[key] || [];
  const next = [...prev.filter((s) => s !== style), style].slice(-6);
  return {
    ...learning,
    stylesTriedPerTopic: {
      ...(learning.stylesTriedPerTopic || {}),
      [key]: next,
    },
    updatedAt: new Date().toISOString(),
  };
}
