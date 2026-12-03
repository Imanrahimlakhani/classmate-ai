import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";

const ai = new GoogleGenAI({
  vertexai: true,
  project: "gdp-event-tcbkeb",
  location: "global",
});
const model = "gemini-3.5-flash";

const svg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="white"/><text x="40" y="120" font-size="36" fill="black">Solve: 2x + 4 = 10</text></svg>`,
);
const png = await sharp(svg).png().toBuffer();

const tools = [
  {
    functionDeclarations: [
      {
        name: "calculator",
        description: "Evaluate math",
        parametersJsonSchema: {
          type: "object",
          properties: { expression: { type: "string" } },
          required: ["expression"],
        },
      },
    ],
  },
];

const contents = [
  {
    role: "user",
    parts: [
      { inlineData: { data: png.toString("base64"), mimeType: "image/png" } },
      {
        text: "Read the question from the image. Use calculator if helpful. Then reply with extractedQuestion and finalAnswer.",
      },
    ],
  },
];

for (let i = 0; i < 5; i++) {
  const response = await ai.models.generateContent({
    model,
    contents,
    config: { temperature: 0.2, tools },
  });
  const parts = response.candidates?.[0]?.content?.parts || [];
  const fcs = parts.filter((p) => p.functionCall);
  console.log(
    "turn",
    i,
    parts.map((p) => ({
      hasFC: !!p.functionCall,
      hasSig: !!(p.thoughtSignature || p.thought_signature),
      name: p.functionCall?.name,
    })),
  );
  if (fcs.length) {
    contents.push({ role: "model", parts });
    contents.push({
      role: "user",
      parts: fcs.map((p) => ({
        functionResponse: {
          name: p.functionCall.name,
          response: { result: { value: 3 } },
        },
      })),
    });
    continue;
  }
  console.log("FINAL", (response.text || "").slice(0, 500));
  break;
}
