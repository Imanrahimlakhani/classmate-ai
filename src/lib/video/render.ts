import { mkdir, writeFile, rm } from "fs/promises";
import path from "path";
import { spawn } from "child_process";
import sharp from "sharp";
import type { VideoScene } from "@/lib/schemas/lesson";
import type { PreferredLanguage } from "@/lib/types";
import { synthesizeSpeech } from "@/lib/video/tts";
import { buildWhiteboardSvg } from "@/lib/video/scenes";
import { MAX_VIDEO_DURATION_SEC } from "@/lib/config";

function run(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: "pipe" });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed (${code}): ${stderr}`));
    });
  });
}

async function probeDurationSec(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    let out = "";
    child.stdout.on("data", (c) => {
      out += c.toString();
    });
    child.on("close", () => {
      const value = Number(out.trim());
      resolve(Number.isFinite(value) ? value : 4);
    });
    child.on("error", () => resolve(4));
  });
}

export async function renderLessonVideo(input: {
  scenes: VideoScene[];
  outputDir: string;
  language: PreferredLanguage;
  generationId: string;
}): Promise<{ outputPath: string; durationSec: number }> {
  await mkdir(input.outputDir, { recursive: true });
  const frameDir = path.join(input.outputDir, "frames");
  const audioDir = path.join(input.outputDir, "audio");
  await mkdir(frameDir, { recursive: true });
  await mkdir(audioDir, { recursive: true });

  const concatLines: string[] = [];
  let totalDuration = 0;
  const scenes = input.scenes.slice(0, 12);

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i]!;
    const svg = buildWhiteboardSvg(scene);
    const pngPath = path.join(frameDir, `scene-${i}.png`);
    const mp3Path = path.join(audioDir, `scene-${i}.mp3`);

    await sharp(Buffer.from(svg)).png().toFile(pngPath);
    const audio = await synthesizeSpeech(scene.narration, input.language);
    await writeFile(mp3Path, audio);

    const duration = Math.min(
      Math.max(await probeDurationSec(mp3Path), scene.durationHintSec || 3),
      20,
    );

    if (totalDuration + duration > MAX_VIDEO_DURATION_SEC) break;
    totalDuration += duration;

    const sceneMp4 = path.join(input.outputDir, `scene-${i}.mp4`);
    await run("ffmpeg", [
      "-y",
      "-loop",
      "1",
      "-i",
      pngPath,
      "-i",
      mp3Path,
      "-c:v",
      "libx264",
      "-tune",
      "stillimage",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-pix_fmt",
      "yuv420p",
      "-shortest",
      "-t",
      duration.toFixed(2),
      sceneMp4,
    ]);

    concatLines.push(`file '${sceneMp4.replace(/\\/g, "/")}'`);
  }

  if (!concatLines.length) {
    throw new Error("No video scenes were rendered.");
  }

  const listPath = path.join(input.outputDir, "concat.txt");
  await writeFile(listPath, concatLines.join("\n"), "utf8");

  const outputPath = path.join(input.outputDir, `${input.generationId}.mp4`);
  await run("ffmpeg", [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-c",
    "copy",
    outputPath,
  ]);

  // Best-effort cleanup of intermediates (keep final mp4)
  try {
    await rm(frameDir, { recursive: true, force: true });
    await rm(audioDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }

  return { outputPath, durationSec: totalDuration };
}
