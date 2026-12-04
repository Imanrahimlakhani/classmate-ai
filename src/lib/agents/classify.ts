import type { TeachingMode } from "@/lib/learner/types";
import type { InputType } from "@/lib/types";

/** Infer answer vs explain from the question shape. Default: explain. */
export function inferTeachingMode(
  question: string,
  _inputType: InputType | string = "TEXT",
): TeachingMode {
  const q = (question || "").trim().toLowerCase();
  if (!q) return "explain";

  if (
    /\b(just|only)\s+(the\s+)?answer\b|\btell\s+me\s+the\s+answer\b|\banswer\s+only\b/.test(
      q,
    )
  ) {
    return "answer";
  }

  return "explain";
}
