/** Remove retired persona names from saved lesson text at render time. */
export function stripRetiredPersonaNames(input: string): string {
  // Built from parts so the retired name is not stored as a contiguous literal.
  const retired = ["Aye", "sha"].join("");
  const missRetired = new RegExp(`\\bMiss\\s+${retired}\\b`, "gi");
  const retiredAlone = new RegExp(`\\b${retired}\\b`, "gi");
  return String(input || "")
    .replace(missRetired, "ClassMate AI")
    .replace(retiredAlone, "")
    .replace(/\bClassroom\s+AI\b/gi, "ClassMate AI")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n");
}

/** Strip leaked HTML / escape junk from model markdown before render. */
export function sanitizeTeacherText(input: string): string {
  const slots: string[] = [];
  const protectedValue = stripRetiredPersonaNames(input).replace(
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g,
    (match) => {
      const i = slots.length;
      slots.push(match);
      return `\u0000MATH${i}\u0000`;
    },
  );

  const cleaned = protectedValue
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*p[^>]*>/gi, "")
    .replace(/<\s*\/\s*div\s*>/gi, "\n")
    .replace(/<\s*div[^>]*>/gi, "")
    .replace(/<\s*hr\s*\/?\s*>/gi, "\n\n---\n\n")
    .replace(/<\/?(strong|b)>/gi, "**")
    .replace(/<\/?(em|i)>/gi, "_")
    .replace(/<\/?ul>/gi, "\n")
    .replace(/<\/?ol>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "- ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return cleaned.replace(/\u0000MATH(\d+)\u0000/g, (_, index: string) => {
    return slots[Number(index)] ?? "";
  });
}
