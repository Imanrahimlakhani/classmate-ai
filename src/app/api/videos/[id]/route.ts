import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { getSignedVideoUrl } from "@/lib/storage/gcs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const snap = await getAdminDb().collection("videoGenerations").doc(id).get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Generation not found." }, { status: 404 });
    }
    const generation = snap.data()!;
    if (generation.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    let videoUrl = generation.videoUrl as string | undefined;
    if (generation.status === "COMPLETED" && generation.storagePath) {
      videoUrl = await getSignedVideoUrl(String(generation.storagePath));
    }

    return NextResponse.json({ generation: { ...generation, videoUrl } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("get video failed", error);
    const detail =
      error instanceof Error ? error.message : "Failed to load video status.";
    return NextResponse.json(
      {
        error:
          /sign|client_email|credentials|authentication/i.test(detail)
            ? "Video is ready but playback URL could not be signed yet. Please retry."
            : detail,
      },
      { status: 500 },
    );
  }
}
