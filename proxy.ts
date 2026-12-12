import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: send signed-out visitors to /login. The real session
// verification (signature, active user, session version) happens on the server
// in lib/auth.ts for every page and action.
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("bms_session");
  if (!hasSession) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/cron|_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|sw.js).*)"],
};
