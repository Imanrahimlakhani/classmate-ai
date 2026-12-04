/** Client-safe friendly AI / API error messages (no raw JSON). */

export function friendlyAiError(err: unknown): string {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "Something went wrong";

  if (/not found|publisher model|404/i.test(msg)) {
    return "The AI model is temporarily unavailable. Tap Retry in a moment.";
  }
  if (/429|resource_exhausted|quota/i.test(msg)) {
    return "We're a bit busy right now. Wait a few seconds and Retry.";
  }
  if (/timeout|deadline|aborted|took too long/i.test(msg)) {
    return "That took too long. Tap Retry — your progress is saved.";
  }
  if (/permission|403|unauth|not signed in/i.test(msg)) {
    return "Please sign in again, then Retry.";
  }
  if (msg.trim().startsWith("{") || msg.includes('"error"')) {
    return "Something went wrong on our side. Tap Retry.";
  }
  return msg.length > 160 ? `${msg.slice(0, 157)}…` : msg || "Something went wrong. Tap Retry.";
}
