import { NextResponse, type NextRequest } from "next/server";

import { normalizeInviteToken } from "@/lib/auth/invite-token";
import { safeNextPath } from "@/lib/auth/safe-next";
import { updateSession } from "@/lib/supabase/proxy";

// /api/push is authenticated by its own shared secret because pg_cron calls it
// without a member session.
const PUBLIC_PREFIXES = [
  "/login",
  "/auth",
  "/privacy",
  "/join",
  "/setup",
  "/api/push",
  "/api/cronache",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectWithRefreshedCookies(
  request: NextRequest,
  response: NextResponse,
  path: string,
): NextResponse {
  const redirectResponse = NextResponse.redirect(new URL(path, request.url));
  for (const cookie of response.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { response, user, configured } = await updateSession(request);

  const { pathname, search } = request.nextUrl;

  // Without Supabase configuration nothing can be authenticated. Send every
  // page to a static setup screen instead of surfacing runtime errors.
  if (!configured) {
    if (pathname === "/setup") return response;
    return redirectWithRefreshedCookies(request, response, "/setup");
  }

  if (pathname === "/login" && user) {
    const invite = normalizeInviteToken(request.nextUrl.searchParams.get("invite"));
    if (invite) {
      return redirectWithRefreshedCookies(request, response, `/onboarding?invite=${invite}`);
    }

    const requestedNext = safeNextPath(request.nextUrl.searchParams.get("next"));
    const next = requestedNext.startsWith("/login") ? "/" : requestedNext;
    return redirectWithRefreshedCookies(request, response, next);
  }

  if (!user && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.url);
    const requested = `${pathname}${search}`;
    if (requested !== "/") {
      loginUrl.searchParams.set("next", requested);
    }
    return redirectWithRefreshedCookies(
      request,
      response,
      `${loginUrl.pathname}${loginUrl.search}`,
    );
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on every route except static assets and files with an extension.
     * Authorization is still enforced in the database and in server code;
     * this proxy only handles session refresh and coarse redirects.
     */
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|txt|xml|js|html|wav|mp3)$).*)",
  ],
};
