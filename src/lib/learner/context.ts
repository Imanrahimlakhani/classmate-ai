import { getAdminDb } from "@/lib/firebase/admin";
import type { LearnerLearning, LearnerProfile } from "@/lib/learner/types";
import {
  INTERESTS,
  LEARNING_STYLES,
  emptyLearnerLearning,
  emptyLearnerProfile,
  gradeNumberFromLabel,
} from "@/lib/learner/types";
import { inferLearnerStage } from "@/lib/learner/stage";

export type LearnerBundle = {
  profile: LearnerProfile;
  learning: LearnerLearning;
};

/** Load profile + learning from Firestore with safe defaults. */
export async function getLearnerProfile(uid: string): Promise<LearnerBundle> {
  try {
    const snap = await getAdminDb().collection("users").doc(uid).get();
    if (!snap.exists) {
      return {
        profile: emptyLearnerProfile(),
        learning: emptyLearnerLearning(),
      };
    }
    const data = snap.data() || {};
    const profile = emptyLearnerProfile({
      ...(data.profile as Partial<LearnerProfile> | undefined),
    });
    const learning = emptyLearnerLearning({
      ...(data.learning as Partial<LearnerLearning> | undefined),
    });
    return { profile, learning };
  } catch {
    return {
      profile: emptyLearnerProfile(),
      learning: emptyLearnerLearning(),
    };
  }
}

function stageVocabGuidance(
  stage: ReturnType<typeof inferLearnerStage>,
  program?: string | null,
): string {
  const prog = (program || "").toLowerCase();
  const isAccounting =
    /account|finance|bba|commerce|audit|cma|acca|ca\b/.test(prog);

  switch (stage) {
    case "school":
      return "Use simple vocabulary, short sentences, and concrete examples. Avoid jargon. Never use advanced linguistics terms.";
    case "secondary":
      return "Use clear board-exam language; introduce technical terms gently with a one-line gloss.";
    case "university":
      if (isAccounting) {
        return "Use undergrad accounting language: adjusting entries, capital interest, profit sharing, ledgers. Prefer Financial Accounting / Cost Accounting / Business Math / Economics / Auditing examples — never 'future engineer' metaphors.";
      }
      return "Use technical, rigorous vocabulary with proper notation and short derivations where useful. Match the student's degree subjects.";
    case "self_learner":
      return "Be exam-focused: concise strategies, high-yield points, and practiced phrasing.";
  }
}

/** Short (~150 words) block for every agent system/user prompt. */
export function buildLearnerContext(
  profile: LearnerProfile | null | undefined,
  learning?: LearnerLearning | null,
): string {
  if (!profile?.onboardingCompleted) {
    return "LEARNER PROFILE: not set yet. Infer level from the question. Be warm, patient, and clear like a warm classroom teacher. Never say 'wrong'.";
  }

  const nickname = profile.nickname || profile.name || "friend";
  const stage = inferLearnerStage(profile);
  const ageBit = profile.age ? `, age ${profile.age}` : "";
  const styleLabels = (profile.learningStyles || [])
    .map((id) => LEARNING_STYLES.find((s) => s.id === id)?.label || id)
    .slice(0, 3)
    .join(" and ");
  const interests = (profile.interests || [])
    .map((id) => INTERESTS.find((i) => i.id === id)?.label || id)
    .slice(0, 4)
    .join(", ");

  const confidence = profile.subjectConfidence || {};
  const struggling = Object.entries(confidence)
    .filter(([, c]) => c === "struggling")
    .map(([s]) => s)
    .slice(0, 3);
  const confident = Object.entries(confidence)
    .filter(([, c]) => c === "confident")
    .map(([s]) => s)
    .slice(0, 3);

  const levelEntries = Object.entries(profile.levels || {}).slice(0, 4);
  const levelText =
    levelEntries.map(([s, l]) => `${s} ≈ ${l}`).join("; ") ||
    `around ${profile.grade}`;

  const lang =
    profile.language === "ur"
      ? profile.script === "roman"
        ? "Roman Urdu"
        : "Urdu script"
      : profile.language === "mix"
        ? profile.script === "urdu"
          ? "English + Urdu script mix"
          : "English + Roman Urdu mix"
        : "English";

  const placeBits: string[] = [];
  if (profile.university) placeBits.push(profile.university);
  if (profile.program) placeBits.push(profile.program);
  if (profile.semester) placeBits.push(profile.semester);
  if (profile.examGoal) placeBits.push(`goal: ${profile.examGoal}`);

  const misconceptions = (learning?.misconceptions || [])
    .slice(0, 3)
    .map((m) => m.description || m.type)
    .filter(Boolean);
  const mastered = (learning?.mastered || [])
    .slice(0, 3)
    .map((m) => m.topic)
    .filter(Boolean);

  const a11y: string[] = [];
  if (profile.accessibility?.simplerWords) a11y.push("simple words");
  if (profile.accessibility?.biggerText || profile.accessibility?.largeText) {
    a11y.push("short paragraphs");
  }
  if (profile.accessibility?.readAloud) a11y.push("speakable sentences");
  if (profile.accessibility?.dyslexiaFriendly) a11y.push("dyslexia-friendly pacing");
  if (profile.accessibility?.highContrast) a11y.push("high-contrast clarity");

  const hard =
    struggling.length > 0
      ? struggling.join(", ")
      : (profile.hardSubjects || []).slice(0, 3).join(", ");

  const parts = [
    `Student: ${profile.name || nickname} (call them '${nickname}')${ageBit}, stage=${stage}, ${profile.grade}${profile.board ? `, ${profile.board} board` : ""}.`,
    placeBits.length ? `Context: ${placeBits.join(" · ")}.` : "",
    `Levels: ${levelText}. Prefers ${styleLabels || "step-by-step"}.`,
    hard ? `Needs help with: ${hard}.` : "",
    confident.length ? `Feels strong in: ${confident.join(", ")}.` : "",
    interests ? `Likes: ${interests}.` : "",
    `Language: ${lang}.`,
    misconceptions.length
      ? `Recent mistakes: ${misconceptions.join("; ")}.`
      : "",
    mastered.length ? `Mastered: ${mastered.join("; ")}.` : "",
    a11y.length ? `Accessibility: ${a11y.join(", ")}.` : "",
    stageVocabGuidance(stage, profile.program),
    profile.language === "en"
      ? "Language lock: English only — no Urdu greetings or interjections (no Assalam-o-Alaikum, Shabash, Bohat acha) unless the learner language is Mix/Urdu."
      : profile.language === "mix"
        ? "Mix mode: light Urdu encouragements OK alongside English."
        : "Respond primarily in Urdu as configured.",
    `Baseline grade number ~${gradeNumberFromLabel(profile.grade)}. Celebrate effort; never say "wrong" or "incorrect".`,
  ];

  const text = parts.filter(Boolean).join(" ");
  const words = text.split(/\s+/);
  if (words.length <= 160) return `LEARNER PROFILE\n${text}`;
  return `LEARNER PROFILE\n${words.slice(0, 160).join(" ")}…`;
}

/** Back-compat overload used by older call sites. */
export function buildLearnerContextFromProfileOnly(
  profile: LearnerProfile | null | undefined,
): string {
  return buildLearnerContext(profile, null);
}
