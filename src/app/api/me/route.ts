import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getUserProfile, updateUserSettings } from "@/lib/credits/credits";


export async function GET(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const profile = await getUserProfile(token.uid);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }
    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to load profile." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const body = await request.json();
    await updateUserSettings(token.uid, {
      preferredLanguage: body.preferredLanguage,
      learningLevel: body.learningLevel,
      displayName: body.displayName,
    });
    const profile = await getUserProfile(token.uid);
    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to update settings." }, { status: 500 });
  }
}
