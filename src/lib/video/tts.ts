import textToSpeech from "@google-cloud/text-to-speech";
import { GCP_PROJECT_ID } from "@/lib/config";
import type { PreferredLanguage } from "@/lib/types";

const client = new textToSpeech.TextToSpeechClient({
  projectId: GCP_PROJECT_ID,
});

function escapeSsml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toSsml(text: string, language: string): string {
  const trimmed = text.trim();
  const rate = language.startsWith("ur") ? "95%" : "100%";
  // Gentle pauses for kid-friendly narration.
  const withBreaks = escapeSsml(trimmed)
    .replace(/([.!?۔؟])\s+/g, `$1<break time="350ms"/> `)
    .replace(/,\s+/g, `,<break time="180ms"/> `);
  return `<speak><prosody rate="${rate}">${withBreaks}</prosody></speak>`;
}

export function estimateSpeechDurationSec(text: string, language: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const wpm = language.startsWith("ur") ? 110 : 145;
  return Math.max(2.2, Math.min(18, (words / wpm) * 60 + 0.6));
}

export async function synthesizeSpeech(
  text: string,
  language: PreferredLanguage | string,
): Promise<Buffer> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("TTS text is empty.");
  }

  const isUrdu = language === "ur" || String(language).startsWith("ur");
  // Prefer ur-PK for Pakistani Urdu; fall back to ur-IN if unavailable.
  const languageCode = isUrdu ? "ur-PK" : "en-US";
  const voiceName = isUrdu ? "ur-PK-Standard-A" : "en-US-Chirp3-HD-Aoede";
  const ssml = toSsml(trimmed, languageCode);

  async function synthesize(code: string, name: string) {
    const [response] = await client.synthesizeSpeech({
      input: { ssml },
      voice: { languageCode: code, name },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: code.startsWith("ur") ? 0.95 : 1.0,
      },
    });
    return response.audioContent;
  }

  try {
    let audio: Uint8Array | string | null | undefined;
    try {
      audio = await synthesize(languageCode, voiceName);
    } catch (err) {
      if (!isUrdu) throw err;
      audio = await synthesize("ur-IN", "ur-IN-Standard-A");
    }

    if (!audio) {
      throw new Error(
        isUrdu
          ? "Urdu TTS failed. Ensure ur-PK/ur-IN voices are enabled for your Google Cloud project."
          : "Text-to-speech returned empty audio.",
      );
    }

    return Buffer.from(audio as Uint8Array);
  } catch (error) {
    if (isUrdu) {
      throw new Error(
        `Urdu TTS is unavailable: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
    throw error;
  }
}
