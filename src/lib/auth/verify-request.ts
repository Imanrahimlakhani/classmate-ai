import type { DecodedIdToken } from "firebase-admin/auth";
import { adminAuth } from "@/lib/firebase/admin";

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly status = 401,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export async function verifyBearerToken(req: Request): Promise<DecodedIdToken> {
  const header =
    req.headers.get("authorization") ?? req.headers.get("Authorization");

  if (!header) {
    throw new AuthError("Missing Authorization header.", 401);
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) {
    throw new AuthError("Authorization header must use Bearer token scheme.", 401);
  }

  const idToken = match[1].trim();
  if (!idToken) {
    throw new AuthError("Bearer token is empty.", 401);
  }

  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid Firebase ID token.";
    throw new AuthError(`Token verification failed: ${message}`, 401);
  }
}