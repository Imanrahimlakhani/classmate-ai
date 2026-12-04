/**
 * Compatibility shim — all Gemini access goes through `@/lib/ai/model`.
 */
export {
  getAiClient as getGeminiClient,
  getGenAI,
  getGeminiModelName,
  getStrongModel,
  getFastModel,
  generateWithFallback,
  friendlyAiError,
} from "@/lib/ai/model";
