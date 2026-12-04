export const SUBJECTS = [
  "Math",
  "Science",
  "English",
  "Urdu",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer",
  "Islamiat",
  "Pak Studies",
] as const;

export const GRADES = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "O Level",
  "A Level",
] as const;

export const BOARDS = [
  "Federal",
  "Punjab",
  "Sindh",
  "KPK",
  "Balochistan",
  "AJK",
  "Cambridge",
  "Aga Khan",
  "Other",
] as const;

export const LEARNING_STYLES = [
  {
    id: "pictures",
    label: "Pictures & diagrams",
    emoji: "🖼️",
    styleKey: "diagram",
  },
  {
    id: "steps",
    label: "Step-by-step",
    emoji: "🪜",
    styleKey: "steps",
  },
  {
    id: "stories",
    label: "Stories & real life",
    emoji: "📖",
    styleKey: "story",
  },
  {
    id: "quick",
    label: "Short & quick",
    emoji: "⚡",
    styleKey: "short",
  },
  {
    id: "listening",
    label: "Listening (read aloud)",
    emoji: "🎧",
    styleKey: "listen",
  },
] as const;

export const INTERESTS = [
  { id: "cricket", label: "Cricket", emoji: "🏏" },
  { id: "games", label: "Gaming", emoji: "🎮" },
  { id: "coding", label: "Coding", emoji: "💻" },
  { id: "cooking", label: "Cooking", emoji: "🍳" },
  { id: "cars", label: "Cars", emoji: "🚗" },
  { id: "space", label: "Space", emoji: "🚀" },
  { id: "anime", label: "Anime", emoji: "🎌" },
  { id: "music", label: "Music", emoji: "🎵" },
  { id: "business", label: "Business", emoji: "📈" },
  { id: "medicine", label: "Medicine", emoji: "🩺" },
  { id: "sports", label: "Sports", emoji: "⚽" },
  { id: "art", label: "Art", emoji: "🎨" },
  { id: "cartoons", label: "Cartoons", emoji: "📺" },
  { id: "animals", label: "Animals", emoji: "🐾" },
  { id: "tech", label: "Tech", emoji: "💻" },
] as const;

export type LearnerLanguage = "en" | "ur" | "mix";
export type LearnerScript = "latin" | "urdu" | "roman";
export type TeachingMode = "answer" | "explain" | "guide";
export type LearnerStage =
  | "school"
  | "secondary"
  | "university"
  | "self_learner";

export type SubjectConfidence = "confident" | "okay" | "struggling";

export type ReexplainStyle =
  | "diagram"
  | "story"
  | "smaller_steps"
  | "simpler_words"
  | "visual_lesson";

export interface LearnerAccessibility {
  readAloud: boolean;
  biggerText: boolean;
  simplerWords: boolean;
  /** Alias for plan field largeText */
  largeText?: boolean;
  dyslexiaFriendly?: boolean;
  highContrast?: boolean;
}

export interface MasteredTopic {
  topic: string;
  subject: string;
  at: string;
}

export interface StoredMisconception {
  topic: string;
  type: string;
  description: string;
  count: number;
  lastSeen: string;
}

export interface LearnerLearning {
  mastered: MasteredTopic[];
  misconceptions: StoredMisconception[];
  recentTopics: string[];
  stylesTriedPerTopic: Record<string, string[]>;
  /** YYYY-MM-DD of last warm-up shown */
  lastWarmupDate?: string | null;
  updatedAt?: string;
}

export interface LearnerProfile {
  name: string;
  nickname: string;
  age?: number | null;
  grade: string;
  board: string;
  /** UI/tone stage — derived from grade if omitted */
  stage?: LearnerStage;
  /** Onboarding path chosen on screen 2 */
  studyPath?:
    | "school"
    | "matric"
    | "intermediate"
    | "university"
    | "self_learner"
    | null;
  language: LearnerLanguage;
  script: LearnerScript;
  hardSubjects: string[];
  likedSubjects: string[];
  /** Per-subject confidence from onboarding chips */
  subjectConfidence?: Record<string, SubjectConfidence>;
  learningStyles: string[];
  interests: string[];
  accessibility: LearnerAccessibility;
  /** University branch */
  university?: string | null;
  program?: string | null;
  semester?: string | null;
  /** Self-learner branch */
  examGoal?: string | null;
  targetDate?: string | null;
  /** Subject → "Grade N" string and/or numeric level in numericLevels */
  levels: Record<string, string>;
  /** Numeric levels for ±0.25 mastery adjustments */
  numericLevels?: Record<string, number>;
  gaps: string[];
  strengths: string[];
  parentEmail?: string | null;
  parentPhone?: string | null;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export function emptyLearnerLearning(
  partial?: Partial<LearnerLearning>,
): LearnerLearning {
  return {
    mastered: [],
    misconceptions: [],
    recentTopics: [],
    stylesTriedPerTopic: {},
    lastWarmupDate: null,
    updatedAt: new Date().toISOString(),
    ...partial,
  };
}

export function emptyLearnerProfile(
  partial?: Partial<LearnerProfile>,
): LearnerProfile {
  return {
    name: "",
    nickname: "",
    age: null,
    grade: "Class 6",
    board: "Federal",
    stage: "school",
    studyPath: null,
    language: "en",
    script: "latin",
    hardSubjects: [],
    likedSubjects: [],
    subjectConfidence: {},
    learningStyles: ["steps"],
    interests: [],
    accessibility: {
      readAloud: false,
      biggerText: false,
      simplerWords: false,
      dyslexiaFriendly: false,
      highContrast: false,
    },
    university: null,
    program: null,
    semester: null,
    examGoal: null,
    targetDate: null,
    levels: {},
    numericLevels: {},
    gaps: [],
    strengths: [],
    parentEmail: null,
    parentPhone: null,
    onboardingCompleted: false,
    updatedAt: new Date().toISOString(),
    ...partial,
  };
}

export function hasCompletedOnboarding(
  profile: LearnerProfile | null | undefined,
): boolean {
  return Boolean(profile?.onboardingCompleted && profile.nickname?.trim());
}

export function preferredLanguageFromLearner(
  profile: LearnerProfile | null | undefined,
): "en" | "ur" {
  if (!profile) return "en";
  if (profile.language === "ur") return "ur";
  if (profile.language === "mix" && profile.script === "urdu") return "ur";
  return "en";
}

export function gradeNumberFromLabel(grade: string): number {
  const m = grade.match(/(\d+)/);
  if (m) return Math.max(1, Math.min(12, Number(m[1])));
  if (/o\s*level/i.test(grade)) return 10;
  if (/a\s*level|fsc|ics|icom|\bfa\b/i.test(grade)) return 12;
  if (/semester\s*(\d+)/i.test(grade)) {
    const sem = Number(RegExp.$1);
    return Math.min(12, 12 + Math.floor((sem - 1) / 2));
  }
  return 6;
}

export function formatGradeLevel(n: number): string {
  const clamped = Math.max(1, Math.min(12, Math.round(n * 4) / 4));
  const whole = Math.round(clamped);
  return `Grade ${whole}`;
}
