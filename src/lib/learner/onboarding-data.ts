import type { LearnerStage } from "@/lib/learner/types";

export type StudyPathId =
  | "school"
  | "matric"
  | "intermediate"
  | "university"
  | "self_learner";

export const STUDY_PATHS: Array<{
  id: StudyPathId;
  emoji: string;
  title: string;
  titleUr: string;
  blurb: string;
  stage: LearnerStage;
}> = [
  {
    id: "school",
    emoji: "🎒",
    title: "School (Class 1–8)",
    titleUr: "اسکول (جماعت ۱–۸)",
    blurb: "Primary & middle school",
    stage: "school",
  },
  {
    id: "matric",
    emoji: "📘",
    title: "Matric / O Levels",
    titleUr: "میٹرک / او لیول",
    blurb: "Class 9–10",
    stage: "secondary",
  },
  {
    id: "intermediate",
    emoji: "📗",
    title: "Intermediate / A Levels",
    titleUr: "انٹرمیڈیٹ / اے لیول",
    blurb: "FSc, ICS, ICom, FA, Class 11–12",
    stage: "secondary",
  },
  {
    id: "university",
    emoji: "🎓",
    title: "University",
    titleUr: "یونیورسٹی",
    blurb: "Bachelor's / Master's",
    stage: "university",
  },
  {
    id: "self_learner",
    emoji: "🧠",
    title: "Self-learner / Exam prep",
    titleUr: "خود سیکھیں / امتحان",
    blurb: "MDCAT, ECAT, NTS, SAT, IELTS, CSS…",
    stage: "self_learner",
  },
];

export const SCHOOL_GRADES = [
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
] as const;

export const MATRIC_GRADES = ["Class 9", "Class 10", "O Level"] as const;

export const INTER_GRADES = [
  "Class 11",
  "Class 12",
  "FSc Pre-Medical",
  "FSc Pre-Engineering",
  "ICS",
  "ICom",
  "FA",
  "A Level",
] as const;

export const ONBOARDING_BOARDS = [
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

export const UNIVERSITIES = [
  "NUST",
  "LUMS",
  "FAST-NUCES",
  "COMSATS",
  "UET Lahore",
  "UET Taxila",
  "IBA Karachi",
  "GIKI",
  "Punjab University (PU)",
  "Karachi University (KU)",
  "Quaid-i-Azam University (QAU)",
  "Habib University",
  "Air University",
  "Bahria University",
  "NED University",
  "SZABIST",
  "ITU Punjab",
  "PIEAS",
  "Aga Khan University",
  "Dow University",
  "King Edward Medical University",
  "NUMS",
  "IIUI",
  "Other",
] as const;

export const DEGREE_PROGRAMS = [
  "BS Computer Science",
  "BS Software Engineering",
  "BS Electrical Engineering",
  "BS Mechanical Engineering",
  "BS Civil Engineering",
  "BBA",
  "MBA",
  "MBBS",
  "BDS",
  "Pharm-D",
  "BS Economics",
  "BS Psychology",
  "BS Mathematics",
  "BS Physics",
  "BS Chemistry",
  "BS Biology",
  "LLB",
  "BS Accounting & Finance",
  "BS Data Science",
  "BS Artificial Intelligence",
  "Other",
] as const;

export const SEMESTERS = [
  "Semester 1",
  "Semester 2",
  "Semester 3",
  "Semester 4",
  "Semester 5",
  "Semester 6",
  "Semester 7",
  "Semester 8",
] as const;

export const EXAM_GOALS = [
  "MDCAT",
  "ECAT",
  "NTS",
  "SAT",
  "IELTS",
  "CSS",
  "PMS",
  "GRE",
  "GMAT",
  "CA / ACCA",
  "Other / personal goal",
] as const;

export const SCHOOL_SUBJECTS = [
  "Math",
  "Science",
  "English",
  "Urdu",
  "Islamiat",
  "Pak Studies",
  "Computer",
  "Social Studies",
] as const;

export const SECONDARY_SUBJECTS = [
  "Math",
  "Physics",
  "Chemistry",
  "Biology",
  "English",
  "Urdu",
  "Computer",
  "Islamiat",
  "Pak Studies",
  "Accounting",
  "Economics",
] as const;

export const UNIVERSITY_SUBJECTS = [
  "Calculus",
  "Linear Algebra",
  "Data Structures",
  "Programming",
  "Physics",
  "Organic Chemistry",
  "Statistics",
  "Accounting",
  "Economics",
  "Anatomy",
  "Discrete Math",
  "Operating Systems",
  "Database Systems",
  "Circuit Analysis",
  "Thermodynamics",
] as const;

/** Degree-aware subject chips — BS Accounting must not show CS/engineering defaults. */
export const ACCOUNTING_SUBJECTS = [
  "Financial Accounting",
  "Cost Accounting",
  "Business Math",
  "Economics",
  "Auditing",
  "Taxation",
  "Business Law",
  "Management Accounting",
] as const;

export const CS_SUBJECTS = [
  "Programming",
  "Data Structures",
  "Discrete Math",
  "Database Systems",
  "Operating Systems",
  "Calculus",
  "Linear Algebra",
  "Statistics",
] as const;

export function subjectsForProgram(program?: string | null): string[] | null {
  const p = (program || "").toLowerCase();
  if (!p) return null;
  if (/account|finance|bba|commerce|audit|cma|acca|\bca\b/.test(p)) {
    return [...ACCOUNTING_SUBJECTS];
  }
  if (/computer|software|cs\b|it\b|data science|ai\b/.test(p)) {
    return [...CS_SUBJECTS];
  }
  if (/medic|mbbs|nursing|pharma/.test(p)) {
    return ["Anatomy", "Physiology", "Biochemistry", "Pathology", "Pharmacology"];
  }
  return null;
}

export const SELF_SUBJECTS = [
  "Biology",
  "Chemistry",
  "Physics",
  "Math",
  "English",
  "Logical Reasoning",
  "General Knowledge",
  "Programming",
  "Economics",
] as const;

export function subjectsForPath(
  path: StudyPathId | null | undefined,
  program?: string | null,
): string[] {
  if (path === "university") {
    const byProgram = subjectsForProgram(program);
    if (byProgram) return byProgram;
  }
  switch (path) {
    case "school":
      return [...SCHOOL_SUBJECTS];
    case "matric":
    case "intermediate":
      return [...SECONDARY_SUBJECTS];
    case "university":
      return [...UNIVERSITY_SUBJECTS];
    case "self_learner":
      return [...SELF_SUBJECTS];
    default:
      return [...SCHOOL_SUBJECTS];
  }
}

export function gradesForPath(path: StudyPathId): readonly string[] {
  switch (path) {
    case "school":
      return SCHOOL_GRADES;
    case "matric":
      return MATRIC_GRADES;
    case "intermediate":
      return INTER_GRADES;
    default:
      return [];
  }
}

export const ONBOARDING_INTERESTS = [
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
] as const;

export const LEARNING_STYLE_CARDS = [
  {
    id: "pictures",
    emoji: "🖼️",
    label: "Pictures & diagrams",
    labelUr: "تصاویر اور ڈایاگرام",
    preview: "Visual sketches & labeled figures",
  },
  {
    id: "steps",
    emoji: "🪜",
    label: "Step by step",
    labelUr: "قدم بہ قدم",
    preview: "One clear step at a time",
  },
  {
    id: "stories",
    emoji: "📖",
    label: "Real-life examples & stories",
    labelUr: "حقیقی مثالیں",
    preview: "Cricket scores, recipes, journeys",
  },
  {
    id: "quick",
    emoji: "⚡",
    label: "Short & to the point",
    labelUr: "مختصر اور سیدھا",
    preview: "Tight bullets, no fluff",
  },
  {
    id: "listening",
    emoji: "🎧",
    label: "Listening (read aloud)",
    labelUr: "سن کر سیکھیں",
    preview: "Speakable lines you can hear",
  },
] as const;

export type SubjectConfidence = "confident" | "okay" | "struggling";

export const CONFIDENCE_CYCLE: SubjectConfidence[] = [
  "okay",
  "confident",
  "struggling",
];

export function confidenceEmoji(c: SubjectConfidence): string {
  if (c === "confident") return "😊";
  if (c === "struggling") return "😟";
  return "😐";
}

export function confidenceLabel(c: SubjectConfidence): string {
  if (c === "confident") return "confident";
  if (c === "struggling") return "struggling";
  return "okay";
}

export function mascotReaction(input: {
  step: string;
  nickname?: string;
  path?: StudyPathId | null;
  subjects?: string[];
  styles?: string[];
  language?: string;
}): string {
  const name = input.nickname?.trim() || "friend";
  switch (input.step) {
    case "identity":
      return input.language === "ur" || input.language === "mix"
        ? `Kya baat hai, ${name}! Urdu ready ✓`
        : `Nice to meet you, ${name}!`;
    case "studies":
      switch (input.path) {
        case "school":
          return "School days — let's make them fun!";
        case "matric":
          return "Matric grind — I've got your back.";
        case "intermediate":
          return "Ooh, college-bound already! 📗";
        case "university":
          return "Ooh, a future engineer! 🚀";
        case "self_learner":
          return "Exam mode activated. Focus time!";
        default:
          return "Tell me where you are — I'll meet you there.";
      }
    case "subjects": {
      const hard = input.subjects?.[0];
      return hard
        ? `${hard}? We'll tame it together.`
        : "Pick what you want help with — no judgment.";
    }
    case "styles":
      return input.styles?.includes("pictures")
        ? "Diagrams it is — my favourite too!"
        : "I'll match how your brain likes to learn.";
    case "comfort":
      return "Comfort settings help me teach you kindly.";
    case "meet":
      return `Hi ${name}! I'm Miss Ayesha — ready when you are.`;
    default:
      return "I'm getting to know you…";
  }
}
