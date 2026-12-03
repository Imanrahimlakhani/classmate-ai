import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Firebase ID tokens are verified client-side and on API routes.
 * Protected app surfaces use <AuthGate /> instead of edge auth.
 */
export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/settings/:path*", "/lesson/:path*"],
};