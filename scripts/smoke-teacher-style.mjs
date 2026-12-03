import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({
  vertexai: true,
  project: "gdp-event-tcbkeb",
  location: "global",
});

const system = `You are ClassMate AI — a warm school teacher. Explain naturally, few sections, no textbook filler, no literal \\n sequences.`;

const schema = {
  type: Type.OBJECT,
  properties: {
    teachingLevel: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ["heading", "body"],
      },
    },
    finalAnswer: { type: Type.STRING },
  },
  required: ["teachingLevel", "sections", "finalAnswer"],
};

const question = `Part 1: A train leaves at 08:35 a.m. and arrives at 11:20 a.m. Find the journey duration.
Part 2: Sara studies for 1 hour 45 minutes in the morning and 2 hours 30 minutes in the evening. Find her total study time.`;

const res = await ai.models.generateContent({
  model: "gemini-3.5-flash",
  contents: `Explain this for a middle-school student like a friendly teacher. Return JSON only.\n\n${question}`,
  config: {
    systemInstruction: system,
    temperature: 0.3,
    responseMimeType: "application/json",
    responseSchema: schema,
  },
});

const parsed = JSON.parse(res.text);
console.log(JSON.stringify(parsed, null, 2));
console.log(
  "literal_backslash_n",
  JSON.stringify(parsed).includes("\\\\n") ||
    Object.values(parsed.sections || {}).some((s) =>
      String(s.body || "").includes("\\n"),
    ),
);
