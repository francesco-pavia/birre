import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type DeezerTrack = { preview?: string };

/**
 * Temporary Deezer dev/test provider resolver.
 *
 * Deezer preview URLs are signed and expire after about an hour, so the
 * browser never receives a stored URL: we verify active group membership,
 * resolve a fresh 30-second preview from the opaque `deezer:<track_id>`
 * reference, and return that short-lived CDN URL for direct browser playback
 * (Deezer's CDN sends `Access-Control-Allow-Origin: *`). Streaming through
 * this function would add serverless latency and stutter; returning only the
 * fresh URL keeps credentials private and playback smooth. No audio is cached.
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

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 5000);
  try {
    const metadata = await fetch(`https://api.deezer.com/track/${trackId}`, {
      signal: abort.signal,
      cache: "no-store",
    });
    if (!metadata.ok) {
      return NextResponse.json({ error: "Audio non disponibile" }, { status: 502 });
    }
    const track = (await metadata.json()) as DeezerTrack;
    const preview = track.preview;
    if (!preview || new URL(preview).hostname !== "cdnt-preview.dzcdn.net") {
      return NextResponse.json({ error: "Audio non disponibile" }, { status: 404 });
    }
    return NextResponse.json(
      { url: preview },
      { headers: { "Cache-Control": "no-store, private" } },
    );
  } catch {
    return NextResponse.json({ error: "Audio non disponibile" }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
