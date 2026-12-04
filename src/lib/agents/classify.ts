import type { TeachingMode } from "@/lib/learner/types";
import type { InputType } from "@/lib/types";

/** Infer guide vs explain from the question shape. */
export function inferTeachingMode(
  question: string,
  inputType: InputType | string = "TEXT",
): TeachingMode {
  if (inputType === "CAMERA" || inputType === "UPLOAD") return "guide";

  const q = (question || "").trim().toLowerCase();
  if (!q) return "explain";

  const guideHints =
    /\b(solve|find|calculate|compute|evaluate|simplify|expand|factori[sz]e|work\s*out|answer|how\s+many|what\s+is\s+the\s+value|x\s*=)\b/i;
  const explainHints =
    /\b(what\s+is|what\s+are|why|explain|describe|define|how\s+does|how\s+do|tell\s+me\s+about|meaning\s+of)\b/i;

  if (explainHints.test(q) && !guideHints.test(q)) return "explain";
  if (guideHints.test(q)) return "guide";
  // Equations often look like homework even without verbs.
  if (/=/.test(q) && /[0-9x]/i.test(q)) return "guide";
  return "explain";
}
