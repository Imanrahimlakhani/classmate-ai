/** Normalize answers for local mastery grading (no model call). */
export function normalizeAnswer(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\$/g, "")
    .replace(/\\frac\s*\{([^}]*)\}\s*\{([^}]*)\}/g, "$1/$2")
    .replace(/[^a-z0-9./=-]+/g, "")
    .replace(/^x=/i, "")
    .trim();
}

export function answersMatchLocally(
  studentAnswer: string,
  expectedAnswer: string,
): boolean {
  const a = normalizeAnswer(studentAnswer);
  const b = normalizeAnswer(expectedAnswer);
  if (!a || !b) return false;
  if (a === b) return true;
  const numA = Number(a.replace(/=/g, ""));
  const numB = Number(b.replace(/=/g, ""));
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA === numB) {
    return true;
  }
  // Containment for short equivalents ("4" vs "x=4")
  if (a.length <= 24 && b.length <= 24 && (a.includes(b) || b.includes(a))) {
    return true;
  }
  return false;
}
