import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Fast gate: no session cookie, no portal. Signature and role checks happen
// again on the server for every page and action (see lib/data/repo.ts).
export function proxy(request: NextRequest) {
  if (!request.cookies.get("seed_session")?.value) {
    const url = new URL("/signin", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/portal/:path*"],
};
