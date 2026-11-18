import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseConfig, hasSupabaseConfig } from "./config";
import type { Database } from "./database.types";

type SessionRefresh = {
  response: NextResponse;
  user: { id: string } | null;
  configured: boolean;
};

/**
 * Refresh the Supabase session on every matched request and copy the updated
 * auth cookies onto the response. This keeps Server Components consistent.
 */
export async function updateSession(request: NextRequest): Promise<SessionRefresh> {
  let response = NextResponse.next({ request });

  if (!hasSupabaseConfig()) {
    return { response, user: null, configured: false };
  }

  const { url, key } = getSupabaseConfig();
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Do not add logic between client creation and getUser(): Supabase needs
  // this call to refresh a possibly expired session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return {
    response,
    user: user ? { id: user.id } : null,
    configured: true,
  };
}
