import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type DeezerTrack = { preview?: string };

/**
 * Temporary Deezer dev/test provider proxy.
 *
 * Deezer preview URLs are signed and expire after about an hour, so the
 * browser never receives a stored URL: we verify active group membership,
 * resolve a fresh preview from the opaque `deezer:<track_id>` reference, and
 * stream the 30-second MP3 with no-store caching. No full-track URL, expired
 * URL or credential ever reaches the browser, and no audio is cached locally.
 */
async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), ms);
  try {
    return await fetch(url, { signal: abort.signal, cache: "no-store" });
  } finally {
    clearTimeout(timeout);
  }
}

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
    .select("clip_path, active")
    .eq("id", songId)
    .maybeSingle();
  if (!song || !song.active || !song.clip_path?.startsWith("deezer:")) {
    return NextResponse.json({ error: "Audio non disponibile" }, { status: 404 });
  }

  const trackId = song.clip_path.slice("deezer:".length);
  if (!/^\d+$/.test(trackId)) {
    return NextResponse.json({ error: "Audio non disponibile" }, { status: 404 });
  }

  try {
    const metadata = await fetchWithTimeout(`https://api.deezer.com/track/${trackId}`, 5000);
    if (!metadata.ok) {
      return NextResponse.json({ error: "Audio non disponibile" }, { status: 502 });
    }
    const track = (await metadata.json()) as DeezerTrack;
    if (!track.preview?.startsWith("https://")) {
      return NextResponse.json({ error: "Audio non disponibile" }, { status: 404 });
    }

    const upstream = await fetchWithTimeout(track.preview, 8000);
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
  }
}
