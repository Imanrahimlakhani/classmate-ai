/** Make chemistry/math formula strings KaTeX-friendly for display. */
export function formatFormulaForDisplay(raw: string): string {
  let f = String(raw || "").trim();
  if (!f) return "";
  if (f.includes("$")) return f;

  f = f
    .replace(/−>/g, " \\rightarrow ")
    .replace(/->/g, " \\rightarrow ")
    .replace(/=>/g, " \\rightarrow ")
    .replace(/←-/g, " \\leftarrow ")
    .replace(/<-/g, " \\leftarrow ");

  // Simple chemistry subscripts: CO2 → CO_{2}, H2O → H_{2}O
  if (!f.includes("_") && !f.includes("\\")) {
    f = f.replace(/([A-Za-z\)])(\d+)/g, "$1_{$2}");
  }

  return `$$${f}$$`;
}
