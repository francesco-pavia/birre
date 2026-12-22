"use server";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

import { fail, ok, parseCreated, parseState } from "./parse";
import type { BirrevisionActionState } from "./types";

function game(form: FormData): string {
  return String(form.get("game_id") ?? "");
}

async function mutate(
  rpc: string,
  args: Record<string, unknown>,
  success: string,
  failure: string,
): Promise<BirrevisionActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    rpc as keyof Database["public"]["Functions"],
    args as never,
  );
  if (error) {
    console.error(`[birrevision] ${rpc} failed`, { code: error.code, message: error.message });
    if (error.message.includes("Non ci sono abbastanza")) {
      return fail("Non ci sono ancora abbastanza giocatori per iniziare.");
    }
    if (error.message.includes("Il tempo per rispondere")) {
      return fail("Il tempo per rispondere è finito.");
    }
    if (error.message.includes("Stanza non trovata")) {
      return fail("Codice stanza non trovato. Controlla il codice e riprova.");
    }
    if (error.message.includes("già iniziata")) {
      return fail("Questa partita è già iniziata.");
    }
    return fail(failure);
  }
  return ok(success, parseState(data));
}

export async function createBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  const title = String(form.get("title") ?? "").trim();
  const categories = [...new Set(form.getAll("categories").map(String).filter(Boolean))];
  const rounds = Number(form.get("rounds") ?? 10);
  const minPlayers = Number(form.get("min_players") ?? 1);
  const heartbeatTimeout = Number(form.get("heartbeat_timeout") ?? 30);
  const answerSeconds = Number(form.get("answer_seconds") ?? 30);
  const leadSeconds = Number(form.get("lead_seconds") ?? 8);
  const conversionRate = Number(form.get("conversion_rate") ?? 100);

  if (title.length < 3 || title.length > 140 || categories.length === 0) {
    return fail("Scegli un titolo e almeno una categoria.");
  }
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 20) {
    return fail("Il numero di round non è valido.");
  }
  if (
    !Number.isInteger(minPlayers) ||
    minPlayers < 1 ||
    minPlayers > 8 ||
    !Number.isInteger(heartbeatTimeout) ||
    heartbeatTimeout < 10 ||
    heartbeatTimeout > 120 ||
    !Number.isInteger(answerSeconds) ||
    answerSeconds < 10 ||
    answerSeconds > 120 ||
    !Number.isInteger(leadSeconds) ||
    leadSeconds < 3 ||
    leadSeconds > 30 ||
    !Number.isInteger(conversionRate) ||
    conversionRate < 10 ||
    conversionRate > 1000
  ) {
    return fail("Le impostazioni della partita non sono valide.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_create", {
    p_title: title,
    p_categories: categories,
    p_rounds: rounds,
    p_min_players: minPlayers,
    p_heartbeat_timeout: heartbeatTimeout,
    p_answer_seconds: answerSeconds,
    p_lead_seconds: leadSeconds,
    p_conversion_rate: conversionRate,
  });
  if (error) {
    console.error("[birrevision] create failed", error.message);
    return fail("Non siamo riusciti a creare la stanza.");
  }
  const created = parseCreated(data);
  if (!created) return fail("Non siamo riusciti a creare la stanza.");
  return {
    status: "saved",
    message: "Stanza creata. Gli amici possono entrare dalle Stanze aperte.",
    createdGameId: created.gameId,
    state: null,
  };
}

export async function joinBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  const code = String(form.get("code") ?? "").trim();
  if (!code) return fail("Inserisci il codice della stanza.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_join", { p_code: code });
  if (error) {
    console.error("[birrevision] join failed", error.message);
    return error.message.includes("Stanza non trovata")
      ? fail("Codice stanza non trovato.")
      : fail("Non siamo riusciti a entrare nella stanza.");
  }
  return {
    status: "saved",
    message: "Sei entrato nella stanza.",
    createdGameId: String(data),
    state: null,
  };
}

export async function joinBirrevisionRoom(gameId: string): Promise<BirrevisionActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_join_room", { p_game_id: gameId });
  if (error) {
    console.error("[birrevision] join room failed", error.message);
    return error.message.includes("già iniziata")
      ? fail("Questa partita è già iniziata.")
      : fail("Non siamo riusciti a entrare nella stanza.");
  }
  return {
    status: "saved",
    message: "Sei entrato nella stanza.",
    createdGameId: String(data),
    state: null,
  };
}

export async function setBirrevisionReady(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  return mutate(
    "birrevision_set_ready",
    { p_game_id: game(form), p_ready: form.get("ready") !== "false" },
    "Stato aggiornato.",
    "Non siamo riusciti ad aggiornare la tua disponibilità.",
  );
}

export async function startBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  return mutate(
    "birrevision_start",
    { p_game_id: game(form) },
    "Birrevision iniziata!",
    "Non siamo riusciti ad avviare la partita.",
  );
}

export async function cancelBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  return mutate(
    "birrevision_cancel_game",
    { p_game_id: game(form) },
    "Partita annullata.",
    "Non siamo riusciti ad annullare la partita.",
  );
}

export async function leaveBirrevisionGame(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  return mutate(
    "birrevision_leave_game",
    { p_game_id: game(form) },
    "Hai lasciato la partita.",
    "Non siamo riusciti a uscire dalla partita.",
  );
}

export async function leaveBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  return mutate(
    "birrevision_leave",
    { p_game_id: game(form) },
    "Hai lasciato la stanza.",
    "Non siamo riusciti a uscire dalla stanza.",
  );
}

export async function submitBirrevisionAnswer(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  const roundId = String(form.get("round_id") ?? "");
  const title = String(form.get("title") ?? "");
  const artist = String(form.get("artist") ?? "");
  if (!roundId || !title.trim() || !artist.trim()) {
    return fail("Inserisci titolo e artista della canzone.");
  }
  return mutate(
    "birrevision_submit_answer",
    { p_game_id: game(form), p_round_id: roundId, p_title: title, p_artist: artist },
    "Risposta inviata.",
    "Non siamo riusciti a inviare la risposta.",
  );
}

export async function advanceBirrevision(
  _previous: BirrevisionActionState,
  form: FormData,
): Promise<BirrevisionActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_advance_if_due", {
    p_game_id: game(form),
    p_round_id: String(form.get("round_id") ?? ""),
    p_deadline: String(form.get("deadline") ?? ""),
  });
  if (error) {
    console.error("[birrevision] advance failed", error.message);
    return fail("Non siamo riusciti ad aggiornare il round.");
  }
  return ok("", parseState(data));
}

export async function syncBirrevision(gameId: string): Promise<BirrevisionActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_sync", { p_game_id: gameId });
  if (error) {
    console.error("[birrevision] sync failed", error.message);
    return fail("Non siamo riusciti a sincronizzare la partita.");
  }
  return ok("", parseState(data));
}

export async function birrevisionHeartbeat(gameId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("birrevision_heartbeat", { p_game_id: gameId });
  if (error) console.error("[birrevision] heartbeat failed", error.message);
}

export async function claimBirrevisionHost(gameId: string, expectedHost: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("birrevision_claim_host", {
    p_game_id: gameId,
    p_expected_host: expectedHost,
  });
  if (error) console.error("[birrevision] host claim failed", error.message);
}
