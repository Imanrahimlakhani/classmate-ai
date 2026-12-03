import textToSpeech from "@google-cloud/text-to-speech";
import { GCP_PROJECT_ID } from "@/lib/config";
import type { PreferredLanguage } from "@/lib/types";

const client = new textToSpeech.TextToSpeechClient({
  projectId: GCP_PROJECT_ID,
});

export async function synthesizeSpeech(
  text: string,
  language: PreferredLanguage | string,
): Promise<Buffer> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("TTS text is empty.");
  }

  const languageCode =
    language === "ur" || String(language).startsWith("ur")
      ? "ur-IN"
      : "en-US";
  const voiceName =
    languageCode === "ur-IN"
      ? "ur-IN-Standard-A"
      : "en-US-Chirp3-HD-Aoede";

  try {
    const [response] = await client.synthesizeSpeech({
      input: { text: trimmed },
      voice: { languageCode, name: voiceName },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: languageCode === "ur-IN" ? 0.95 : 1.0,
      },
    });

    const audio = response.audioContent;
    if (!audio) {
      if (languageCode === "ur-IN") {
        throw new Error(
          "Urdu TTS failed. Ensure ur-IN voices are enabled for your Google Cloud project.",
        );
      }
      throw new Error("Text-to-speech returned empty audio.");
    }

    return Buffer.from(audio as Uint8Array);
  } catch (error) {
    if (languageCode === "ur-IN") {
      throw new Error(
        `Urdu TTS is unavailable: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
    throw error;
  }
}