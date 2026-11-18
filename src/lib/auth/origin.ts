import "server-only";

import { headers } from "next/headers";

/**
 * Public origin used in magic-link and invitation URLs.
 * Prefers NEXT_PUBLIC_SITE_URL and falls back to the incoming request headers
 * so Vercel preview deployments still work.
 */
export async function getRequestOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host) throw new Error("Cannot determine the application origin.");

  const protocol =
    requestHeaders.get("x-forwarded-proto") ??
    (process.env.NODE_ENV === "production" ? "https" : "http");

  return `${protocol}://${host}`;
}
