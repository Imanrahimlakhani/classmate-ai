import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  extractWorksheetQuestions,
  WorksheetExtractError,
} from "@/lib/gemini/worksheet";
import { rateLimit } from "@/lib/rate-limit";
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/config";
import type { StoredWorksheet, WorksheetQuestion } from "@/lib/schemas/worksheet";
import { friendlyAiError } from "@/lib/ai/model";
import { withTimeout } from "@/lib/utils/withTimeout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SCAN_TIMEOUT_MS = 90_000;

function detectMime(buffer: Buffer, declared?: string | null): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (declared && ALLOWED_IMAGE_MIME.has(declared)) return declared;
  return null;
}

export async function GET(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const snap = await getAdminDb()
      .collection("worksheets")
      .where("userId", "==", token.uid)
      .limit(40)
      .get();
    const worksheets = snap.docs
      .map((d) => d.data())
      .sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      )
      .slice(0, 20);
    return NextResponse.json({ worksheets });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("list worksheets failed", error);
    return NextResponse.json({ error: "Failed to list worksheets." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`worksheet:${token.uid}`, 6, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many worksheet scans. Please wait a moment." },
        { status: 429 },
      );
    }

    let body: {
      imageBase64?: string;
      mimeType?: string;
      caption?: string;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    if (!body.imageBase64?.trim()) {
      return NextResponse.json(
        { error: "Upload a worksheet photo to scan." },
        { status: 400 },
      );
    }

    // Cap payload early — huge base64 can OOM the Node process.
    if (body.imageBase64.length > MAX_IMAGE_BYTES * 1.4) {
      return NextResponse.json(
        { error: "Image is too large. Try a clearer, smaller photo (under 8MB)." },
        { status: 400 },
      );
    }

    let bytes: Buffer;
    try {
      bytes = Buffer.from(body.imageBase64, "base64");
    } catch {
      return NextResponse.json(
        { error: "Could not read that image. Re-upload as JPG or PNG." },
        { status: 400 },
      );
    }

    if (bytes.length > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image must be 8MB or smaller." },
        { status: 400 },
      );
    }
    const mime = detectMime(bytes, body.mimeType);
    if (!mime) {
      return NextResponse.json(
        { error: "Only JPG, PNG, and WEBP images are supported." },
        { status: 400 },
      );
    }

    let extracted;
    try {
      extracted = await withTimeout(
        extractWorksheetQuestions({
          imageBase64: body.imageBase64,
          mimeType: mime,
          caption: body.caption,
        }),
        SCAN_TIMEOUT_MS,
        "Worksheet scan",
      );
    } catch (scanErr) {
      console.error("worksheet extract failed", scanErr);
      if (scanErr instanceof WorksheetExtractError) {
        if (scanErr.rawModelOutput) {
          console.error(
            "[worksheet] raw model output:",
            scanErr.rawModelOutput.slice(0, 2000),
          );
        }
        return NextResponse.json(
          { error: scanErr.message },
          { status: scanErr.status || 422 },
        );
      }
      const msg = friendlyAiError(scanErr);
      const status = /timed out/i.test(msg) ? 504 : 500;
      return NextResponse.json(
        {
          error:
            status === 504
              ? "Worksheet scan took too long. Try a clearer crop of just the questions."
              : msg,
        },
        { status },
      );
    }

    const worksheetId = randomUUID();
    const now = new Date().toISOString();
    const questions: WorksheetQuestion[] = extracted.questions.map((q, index) => ({
      id: randomUUID(),
      index,
      label: q.label,
      prompt: q.prompt,
      status: "pending" as const,
    }));

    const document: StoredWorksheet = {
      worksheetId,
      userId: token.uid,
      title: extracted.title,
      subject: extracted.subject,
      language: extracted.language,
      questions,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await getAdminDb().collection("worksheets").doc(worksheetId).set(document);
    } catch (dbErr) {
      console.error("worksheet save failed", dbErr);
      return NextResponse.json(
        { error: "Scanned OK but could not save. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json({ worksheet: document });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("worksheet scan failed", error);
    return NextResponse.json(
      { error: friendlyAiError(error) },
      { status: 500 },
    );
  }
}
