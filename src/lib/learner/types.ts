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
  "Cambridge",
  "Other",
] as const;

export const LEARNING_STYLES = [
  { id: "pictures", label: "Pictures & diagrams", emoji: "🖼️" },
  { id: "steps", label: "Step-by-step", emoji: "🪜" },
  { id: "stories", label: "Stories & real life", emoji: "📖" },
  { id: "quick", label: "Short & quick", emoji: "⚡" },
] as const;

export const INTERESTS = [
  { id: "cricket", label: "Cricket", emoji: "🏏" },
  { id: "games", label: "Games", emoji: "🎮" },
  { id: "cartoons", label: "Cartoons", emoji: "📺" },
  { id: "cooking", label: "Cooking", emoji: "🍳" },
  { id: "animals", label: "Animals", emoji: "🐾" },
  { id: "space", label: "Space", emoji: "🚀" },
  { id: "music", label: "Music", emoji: "🎵" },
  { id: "sports", label: "Sports", emoji: "⚽" },
  { id: "art", label: "Art", emoji: "🎨" },
  { id: "tech", label: "Tech", emoji: "💻" },
] as const;

export type LearnerLanguage = "en" | "ur" | "mix";
export type LearnerScript = "latin" | "urdu" | "roman";

export interface LearnerAccessibility {
  readAloud: boolean;
  biggerText: boolean;
  simplerWords: boolean;
}

export interface LearnerProfile {
  name: string;
  nickname: string;
  age?: number | null;
  grade: string;
  board: string;
  language: LearnerLanguage;
  script: LearnerScript;
  hardSubjects: string[];
  likedSubjects: string[];
  learningStyles: string[];
  interests: string[];
  accessibility: LearnerAccessibility;
  levels: Record<string, string>;
  gaps: string[];
  strengths: string[];
  parentEmail?: string | null;
  parentPhone?: string | null;
  onboardingCompleted: boolean;
  updatedAt: string;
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
    language: "en",
    script: "latin",
    hardSubjects: [],
    likedSubjects: [],
    learningStyles: ["steps"],
    interests: [],
    accessibility: {
      readAloud: false,
      biggerText: false,
      simplerWords: false,
    },
    levels: {},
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
