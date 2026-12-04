import type { LearnerProfile } from "@/lib/learner/types";
import { LEARNING_STYLES, INTERESTS } from "@/lib/learner/types";

/** Short block injected into every teaching agent system/user prompt. */
export function buildLearnerContext(
  profile: LearnerProfile | null | undefined,
): string {
  if (!profile?.onboardingCompleted) {
    return "Learner profile: not set yet. Infer level from the question. Be warm and clear.";
  }

  const styleLabels = profile.learningStyles
    .map(
      (id) =>
        LEARNING_STYLES.find((s) => s.id === id)?.label || id,
    )
    .join(", ");
  const interestLabels = profile.interests
    .map((id) => INTERESTS.find((i) => i.id === id)?.label || id)
    .join(", ");
  const levels =
    Object.entries(profile.levels || {})
      .map(([subject, level]) => `${subject}: ${level}`)
      .join("; ") || "not placed yet";

  const languageRule =
    profile.language === "ur"
      ? profile.script === "roman"
        ? "Write in Roman Urdu (Latin letters), not Urdu script."
        : "Write in Urdu script (نستعلیق)."
      : profile.language === "mix"
        ? profile.script === "urdu"
          ? "Mix English and Urdu script when helpful; prefer Urdu script for explanations."
          : "Mix English and Roman Urdu when helpful; keep math terms clear."
        : "Write in clear English.";

  const styleRule = profile.learningStyles.includes("pictures")
    ? "Lead with diagrams/visualAids when possible."
    : profile.learningStyles.includes("stories")
      ? "Use story / real-life examples (tie to their interests)."
      : profile.learningStyles.includes("quick")
        ? "Keep sections short and punchy."
        : "Use clear step-by-step explanations.";

  const a11y: string[] = [];
  if (profile.accessibility?.simplerWords) {
    a11y.push("Use short sentences and simple words (reading support).");
  }
  if (profile.accessibility?.biggerText) {
    a11y.push("Prefer short paragraphs; avoid dense walls of text.");
  }
  if (profile.accessibility?.readAloud) {
    a11y.push("Write narration-friendly sentences (easy to speak aloud).");
  }

  return `LEARNER PROFILE (follow closely)
- Call the student: "${profile.nickname || profile.name || "friend"}"
- Grade/class: ${profile.grade} · Board: ${profile.board}${profile.age ? ` · Age: ${profile.age}` : ""}
- Language/script: ${languageRule}
- Subject levels: ${levels}
- Finds hard: ${(profile.hardSubjects || []).join(", ") || "n/a"}
- Likes: ${(profile.likedSubjects || []).join(", ") || "n/a"}
- Learning style: ${styleLabels || "step-by-step"} → ${styleRule}
- Interests for examples: ${interestLabels || "everyday school life"}
- Strengths: ${(profile.strengths || []).join("; ") || "n/a"}
- Gaps to gently reinforce: ${(profile.gaps || []).slice(0, 5).join("; ") || "n/a"}
- Accessibility: ${a11y.join(" ") || "standard"}
- Explain at the profile level for THAT subject (not only grade label). Match ${profile.board} syllabus wording when relevant.`;
}
