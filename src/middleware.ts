import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION = "__session";

const PROTECTED = [
  "/app",
  "/learning",
  "/worksheets",
  "/progress",
  "/dashboard",
  "/settings",
  "/credits",
  "/lesson",
  "/worksheet",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION)?.value);

  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/app";
    return NextResponse.redirect(url);
  }

  const isProtected = PROTECTED.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (isProtected && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname === "/dashboard" ? "/app" : pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/app/:path*",
    "/learning/:path*",
    "/worksheets/:path*",
    "/progress/:path*",
    "/dashboard/:path*",
    "/settings/:path*",
    "/credits/:path*",
    "/lesson/:path*",
    "/worksheet/:path*",
  ],
};
