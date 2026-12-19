"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { TeamActionResult, TeamMatchState } from "./team-types";

function toState(data: unknown): TeamMatchState | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  return {
    matchId: String(row.matchId),
    code: String(row.code),
    hostId: String(row.hostId),
    durationSeconds: Number(row.durationSeconds),
    status: String(row.status) as TeamMatchState["status"],
    startsAt: row.startsAt ? String(row.startsAt) : null,
    endsAt: row.endsAt ? String(row.endsAt) : null,
    winnerTeam: row.winnerTeam ? (String(row.winnerTeam) as TeamMatchState["winnerTeam"]) : null,
    viewerTeam: row.viewerTeam ? (String(row.viewerTeam) as TeamMatchState["viewerTeam"]) : null,
    players: Array.isArray(row.players) ? (row.players as TeamMatchState["players"]) : [],
  };
}

function message(error: { message: string }): string {
  if (error.message.includes("No team assigned")) return "Non hai una squadra assegnata questa settimana.";
  if (error.message.includes("Both teams must be ready")) return "Servono entrambe le squadre pronte.";
  if (error.message.includes("Only the host")) return "Solo chi ha creato la stanza può avviare la partita.";
  if (error.message.includes("Match is full")) return "La stanza è piena.";
  if (error.message.includes("Match not available")) return "Partita non disponibile.";
  return "Impossibile completare l'operazione. Riprova.";
}

export async function birreUpCreateMatch(
  durationSeconds: number,
): Promise<{ ok: true; matchId: string; code: string } | { ok: false; error: string }> {
  if (![300, 600, 900, 1200].includes(durationSeconds)) {
    return { ok: false, error: "Durata non valida." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_create_match", {
    p_duration_seconds: durationSeconds,
  });
  if (error) return { ok: false, error: message(error) };
  const row = data as Record<string, unknown>;
  revalidatePath("/play/birre-up");
  return { ok: true, matchId: String(row.matchId), code: String(row.code) };
}

export async function birreUpJoinMatch(code: string): Promise<TeamActionResult> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(clean)) return { ok: false, error: "Codice non valido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_join_match", { p_code: clean });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, state: toState(data)! };
}

export type OpenMatch = {
  matchId: string;
  hostId: string;
  durationSeconds: number;
  playerCount: number;
};

export async function birreUpOpenMatches(): Promise<OpenMatch[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_open_matches");
  if (error) return [];
  return (data as { match_id: string; host_id: string; duration_seconds: number; player_count: number }[]).map(
    (row) => ({
      matchId: row.match_id,
      hostId: row.host_id,
      durationSeconds: row.duration_seconds,
      playerCount: row.player_count,
    }),
  );
}

export async function birreUpJoinOpenMatch(matchId: string): Promise<TeamActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_join_match_by_id", { p_match_id: matchId });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, state: toState(data)! };
}

export async function birreUpSetReady(matchId: string, ready: boolean): Promise<TeamActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_set_ready", {
    p_match_id: matchId,
    p_ready: ready,
  });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, state: toState(data)! };
}

export async function birreUpStartMatch(matchId: string): Promise<TeamActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_start_match", { p_match_id: matchId });
  if (error) return { ok: false, error: message(error) };
  revalidatePath("/play/birre-up");
  return { ok: true, state: toState(data)! };
}

export async function birreUpHeartbeat(matchId: string): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("birre_up_heartbeat", { p_match_id: matchId });
}

export async function birreUpSubmitResult(
  matchId: string,
  maxAltitude: number,
  salsicce: number,
  portal: boolean,
): Promise<TeamActionResult> {
  if (!Number.isFinite(maxAltitude) || !Number.isFinite(salsicce)) {
    return { ok: false, error: "Risultato non valido." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_submit_match_result", {
    p_match_id: matchId,
    p_max_altitude: Math.round(maxAltitude),
    p_salsicce: Math.round(salsicce),
    p_portal: portal,
  });
  if (error) return { ok: false, error: message(error) };
  revalidatePath("/play/birre-up");
  return { ok: true, state: toState(data)! };
}

export async function birreUpMatchState(matchId: string): Promise<TeamActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birre_up_match_state", { p_match_id: matchId });
  if (error) return { ok: false, error: message(error) };
  return { ok: true, state: toState(data)! };
}
