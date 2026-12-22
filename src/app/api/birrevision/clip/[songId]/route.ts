import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Temporary Deezer dev/test provider proxy.
 *
 * The browser never sees the provider's preview URL or any credentials: it
 * requests an opaque same-origin path, we verify active group membership, then
 * stream the 30-second preview with no-store caching so no audio is cached
 * locally or offline.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ songId: string }> },
) {
  const { songId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(songId)) {
    return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Accesso richiesto" }, { status: 401 });
  }
  const { data: membership } = await supabase
    .from("memberships")
    .select("status")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!membership) {
    return NextResponse.json({ error: "Accesso riservato ai membri" }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: song } = await admin
    .from("birrevision_songs")
    .select("clip_path, provider_url, active")
    .eq("id", songId)
    .maybeSingle();
  if (!song || !song.active || !song.clip_path?.startsWith("deezer:") || !song.provider_url) {
    return NextResponse.json({ error: "Audio non disponibile" }, { status: 404 });
  }

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8000);
  try {
    const upstream = await fetch(song.provider_url, { signal: abort.signal, cache: "no-store" });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Audio non disponibile" }, { status: 502 });
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "audio/mpeg",
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Audio non disponibile" }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
