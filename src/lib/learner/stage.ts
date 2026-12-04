import type { LearnerProfile } from "@/lib/learner/types";
import { gradeNumberFromLabel } from "@/lib/learner/types";

export type LearnerStage =
  | "school"
  | "secondary"
  | "university"
  | "self_learner";

export function inferLearnerStage(
  profile?: Pick<LearnerProfile, "grade" | "stage" | "studyPath"> | null,
): LearnerStage {
  if (profile?.stage) return profile.stage;
  const path = profile?.studyPath;
  if (path === "school") return "school";
  if (path === "matric" || path === "intermediate") return "secondary";
  if (path === "university") return "university";
  if (path === "self_learner") return "self_learner";
  const grade = profile?.grade || "";
  if (/self|adult|independent|mdcat|ecat|ielts|css/i.test(grade)) {
    return "self_learner";
  }
  if (/univ|bachelor|bs |ba |bsc|semester|nust|lums|fast/i.test(grade)) {
    return "university";
  }
  if (/o\s*level|a\s*level|matric|fsc|f\.?sc|ics|icom|intermediate/i.test(grade)) {
    return "secondary";
  }
  const n = gradeNumberFromLabel(grade);
  if (n <= 8) return "school";
  if (n <= 12) return "secondary";
  return "self_learner";
}

export function stageCopyTone(stage: LearnerStage): "playful" | "peer" {
  return stage === "school" ? "playful" : "peer";
}
