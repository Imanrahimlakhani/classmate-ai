import { symbolicMath } from "@/lib/gemini/tools";

/** Convert simple LaTeX math into a nerdamer-friendly expression. */
export function latexToPlain(latex: string): string {
  let s = String(latex || "").trim();
  s = s.replace(/^\$+|\$+$/g, "").trim();
  s = s.replace(/\\left|\\right/g, "");
  s = s.replace(/\\,/g, " ").replace(/\\;/g, " ").replace(/\\!/g, "");
  s = s.replace(/\\times|\\cdot|×/g, "*");
  s = s.replace(/\\div|÷/g, "/");
  s = s.replace(/\\pm/g, "+");
  s = s.replace(/\\leq|\\le/g, "<=");
  s = s.replace(/\\geq|\\ge/g, ">=");
  s = s.replace(/\\neq|\\ne/g, "!=");
  s = s.replace(/\\rightarrow|\\to|→/g, "=");
  // \frac{a}{b} → (a)/(b)
  for (let i = 0; i < 8; i++) {
    const next = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "(($1)/($2))");
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\sqrt\s*\{([^{}]+)\}/g, "sqrt($1)");
  s = s.replace(/\\text\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\mathrm\{([^{}]*)\}/g, "$1");
  s = s.replace(/\^\{([^{}]+)\}/g, "^($1)");
  s = s.replace(/_\{([^{}]+)\}/g, "_$1");
  s = s.replace(/[{}]/g, "");
  s = s.replace(/\\/g, "");
  s = s.replace(/\s+/g, "");
  return s;
}

function isConstant(expr: string): boolean {
  const t = expr.trim();
  if (!t) return false;
  if (/^[-+]?\d+(\.\d+)?$/.test(t)) return true;
  try {
    const simplified = symbolicMath(t, "simplify").result.replace(/\s/g, "");
    return /^[-+]?\d+(\.\d+)?$/.test(simplified);
  } catch {
    return false;
  }
}

/** True when two equation/expression steps are algebraically equivalent. */
export function stepsAlgebraicallyEqual(
  previousLatex: string,
  nextLatex: string,
): boolean {
  const a = latexToPlain(previousLatex);
  const b = latexToPlain(nextLatex);
  if (!a || !b) return false;
  if (a === b) return true;

  try {
    if (a.includes("=") && b.includes("=")) {
      const [la, ra] = a.split("=");
      const [lb, rb] = b.split("=");
      if (!la || ra === undefined || !lb || rb === undefined) return false;
      const diffA = symbolicMath(`(${la})-(${ra})`, "simplify").result;
      const diffB = symbolicMath(`(${lb})-(${rb})`, "simplify").result;
      if (diffA.replace(/\s/g, "") === diffB.replace(/\s/g, "")) return true;
      // Same solution set if ratio of differences is a non-zero constant.
      try {
        const ratio = symbolicMath(`(${diffA})/(${diffB})`, "simplify").result;
        if (isConstant(ratio) && ratio.replace(/\s/g, "") !== "0") return true;
      } catch {
        // ignore
      }
      // Compare solved roots when single-variable-ish.
      try {
        const solA = symbolicMath(`${la}=${ra}`, "solve", "x").result;
        const solB = symbolicMath(`${lb}=${rb}`, "solve", "x").result;
        if (solA && solB && solA.replace(/\s/g, "") === solB.replace(/\s/g, "")) {
          return true;
        }
      } catch {
        // ignore
      }
      return false;
    }

    const diff = symbolicMath(`(${a})-(${b})`, "simplify").result;
    return diff.replace(/\s/g, "") === "0";
  } catch {
    // Soft-fail: don't block non-algebra scenes.
    return a.replace(/[^a-zA-Z0-9=+\-*/.]/g, "") ===
      b.replace(/[^a-zA-Z0-9=+\-*/.]/g, "");
  }
}

/** Rough check that a latex line matches the lesson final answer text. */
export function matchesFinalAnswer(
  latexOrText: string,
  finalAnswer: string,
): boolean {
  const plain = latexToPlain(latexOrText).toLowerCase();
  const answerPlain = latexToPlain(finalAnswer).toLowerCase();
  if (!plain || !answerPlain) return true;
  if (plain.includes(answerPlain) || answerPlain.includes(plain)) return true;

  const numsA: string[] = plain.match(/-?\d+(\.\d+)?/g) ?? [];
  const numsB: string[] = answerPlain.match(/-?\d+(\.\d+)?/g) ?? [];
  if (numsA.length && numsB.length) {
    return numsB.every((n) => numsA.includes(n));
  }
  return true;
}
