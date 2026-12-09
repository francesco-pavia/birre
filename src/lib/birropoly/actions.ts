"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { Database, TeamName } from "@/lib/supabase/database.types";

import { fail, ok, parseState } from "./parse";
import type { BirropolyActionState, BirropolyMode } from "./types";

const INITIAL: BirropolyActionState = { status: "idle", message: "" };
export { INITIAL as BIRROPOLY_INITIAL_STATE };

function key(form: FormData): string {
  return String(form.get("idempotency_key") ?? "");
}

function game(form: FormData): string {
  return String(form.get("game_id") ?? "");
}

function refresh(gameId?: string): void {
  revalidatePath("/play");
  revalidatePath("/play/partite");
  revalidatePath("/play/birropoly");
  if (gameId) revalidatePath(`/play/birropoly/${gameId}`);
}

async function mutate(
  rpc: string,
  args: Record<string, unknown>,
  success: string,
  failure: string,
  gameId: string,
): Promise<BirropolyActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    rpc as keyof Database["public"]["Functions"],
    args as never,
  );
  if (error) {
    console.error(`[birropoly] ${rpc} failed`, { code: error.code, message: error.message });
    return fail(
      error.message.includes("Salsicce insufficienti")
        ? "Non hai abbastanza Salsicce 🌭. Vendi Tavoli, ipoteca un immobile o proponi uno scambio."
        : error.message.includes("Non è il tuo turno")
          ? "Non è il tuo turno."
          : error.message.includes("duplicate")
            ? "Azione già registrata."
            : failure,
    );
  }
  refresh(gameId);
  return ok(success, parseState(data));
}

export async function createBirropoly(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  const title = String(form.get("title") ?? "").trim();
  const mode = String(form.get("mode") ?? "individual") as BirropolyMode;
  const invitees = [...new Set(form.getAll("user_id").map(String).filter(Boolean))];
  const creatorPlays = form.get("plays") !== "false";
  const conversionRate = Number(form.get("conversion_rate") ?? 100);
  const voteSeconds = Number(form.get("vote_seconds") ?? 30);

  if (title.length < 3 || !["individual", "teams"].includes(mode)) {
    return fail("Scegli un titolo e una modalità validi.");
  }
  if (!Number.isInteger(conversionRate) || conversionRate < 10) {
    return fail("Il tasso di conversione non è valido.");
  }
  if (!Number.isInteger(voteSeconds) || voteSeconds < 5) {
    return fail("Il tempo di voto non è valido.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birropoly_create", {
    p_title: title,
    p_mode: mode,
    p_invitees: invitees,
    p_creator_plays: creatorPlays,
    p_conversion_rate: conversionRate,
    p_vote_seconds: voteSeconds,
  });
  if (error) {
    console.error("[birropoly] create failed", error.message);
    return fail("Non siamo riusciti a creare la partita.");
  }

  refresh(String(data));
  return { status: "saved", message: "Partita creata. Invita gli amici e attendi l’accettazione." };
}

export async function birropolyHeartbeat(gameId: string): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("birropoly_heartbeat", { p_game_id: gameId });
}

export async function setBirropolyTeam(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_set_team",
    { p_game_id: game(form), p_user: String(form.get("user_id") ?? ""), p_team: String(form.get("team") ?? "") as TeamName },
    "Squadra assegnata.",
    "Non siamo riusciti ad assegnare la squadra.",
    game(form),
  );
}

export async function startBirropoly(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate("birropoly_start", { p_game_id: game(form) }, "Partita iniziata!", "Non siamo riusciti ad avviare la partita.", game(form));
}

export async function respondBirropolyInvite(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_game_invite", {
    p_game_id: game(form),
    p_accept: String(form.get("decision") ?? "") === "accept",
  });
  if (error) return fail("Non siamo riusciti a rispondere all’invito.");
  refresh(game(form));
  return { status: "saved", message: "Risposta registrata." };
}

export async function rollDice(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_roll",
    { p_game_id: game(form), p_idempotency_key: key(form) },
    "Dadi lanciati.",
    "Non siamo riusciti a lanciare i dadi.",
    game(form),
  );
}

export async function buyProperty(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_buy",
    { p_game_id: game(form), p_idempotency_key: key(form) },
    "Immobile acquistato!",
    "Acquisto non riuscito.",
    game(form),
  );
}

export async function declineProperty(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_decline",
    { p_game_id: game(form), p_idempotency_key: key(form) },
    "Asta avviata.",
    "Non siamo riusciti ad avviare l’asta.",
    game(form),
  );
}

export async function placeBid(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  const amount = Number(form.get("amount") ?? 0);
  if (!Number.isInteger(amount) || amount < 1) return fail("Offerta non valida.");
  return mutate(
    "birropoly_bid",
    {
      p_game_id: game(form),
      p_auction_id: String(form.get("auction_id") ?? ""),
      p_amount: amount,
      p_idempotency_key: key(form),
    },
    `Offerta di ${amount} 🌭 registrata.`,
    "Offerta non accettata.",
    game(form),
  );
}

export async function closeAuction(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_close_auction",
    { p_game_id: game(form), p_idempotency_key: key(form) },
    "Asta chiusa.",
    "Non siamo riusciti a chiudere l’asta.",
    game(form),
  );
}

export async function resolveCard(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_resolve_card",
    { p_game_id: game(form), p_idempotency_key: key(form) },
    "Effetto applicato.",
    "Non siamo riusciti a risolvere la carta.",
    game(form),
  );
}

export async function buildTavolo(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_build",
    {
      p_game_id: game(form),
      p_space_index: Number(form.get("space_index") ?? 0),
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Costruzione completata!",
    "Costruzione non riuscita.",
    game(form),
  );
}

export async function mortgageProperty(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_mortgage",
    {
      p_game_id: game(form),
      p_space_index: Number(form.get("space_index") ?? 0),
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Immobile ipotecato.",
    "Ipoteca non riuscita.",
    game(form),
  );
}

export async function unmortgageProperty(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_unmortgage",
    {
      p_game_id: game(form),
      p_space_index: Number(form.get("space_index") ?? 0),
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Immobile riscattato.",
    "Riscatto non riuscito.",
    game(form),
  );
}

export async function sellBuilding(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_sell_building",
    {
      p_game_id: game(form),
      p_space_index: Number(form.get("space_index") ?? 0),
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Tavolo venduto.",
    "Vendita non riuscita.",
    game(form),
  );
}

export async function jailDecision(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_jail_decision",
    {
      p_game_id: game(form),
      p_choice: String(form.get("choice") ?? ""),
      p_idempotency_key: key(form),
    },
    "Scelta registrata.",
    "Non puoi uscire dal Centro in questo modo.",
    game(form),
  );
}

export async function proposeTrade(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  const parseSpaces = (raw: string) =>
    raw
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value >= 0 && value < 40);
  const offer = { money: Number(form.get("offer_money") ?? 0), spaces: parseSpaces(String(form.get("offer_spaces") ?? "")) };
  const request = { money: Number(form.get("request_money") ?? 0), spaces: parseSpaces(String(form.get("request_spaces") ?? "")) };
  return mutate(
    "birropoly_propose_trade",
    {
      p_game_id: game(form),
      p_to_user_id: String(form.get("to_user_id") ?? ""),
      p_offer: offer,
      p_request: request,
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Scambio proposto.",
    "Scambio non valido.",
    game(form),
  );
}

export async function respondTrade(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_respond_trade",
    {
      p_game_id: game(form),
      p_trade_id: String(form.get("trade_id") ?? ""),
      p_approve: String(form.get("decision") ?? "") === "accept",
      p_approval_key: String(form.get("approval_key") ?? "") || null,
      p_idempotency_key: key(form),
    },
    "Risposta allo scambio registrata.",
    "Non siamo riusciti a rispondere allo scambio.",
    game(form),
  );
}

export async function teamVote(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_team_vote",
    {
      p_game_id: game(form),
      p_approve: String(form.get("decision") ?? "") === "approve",
      p_idempotency_key: key(form),
    },
    "Voto registrato.",
    "Voto non accettato.",
    game(form),
  );
}

export async function teamDecide(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_team_decide",
    {
      p_game_id: game(form),
      p_approve: String(form.get("decision") ?? "") === "approve",
      p_idempotency_key: key(form),
    },
    "Parità risolta.",
    "Non puoi decidere ora.",
    game(form),
  );
}

export async function approveAction(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_approve_action",
    {
      p_game_id: game(form),
      p_action_key: String(form.get("approval_key") ?? ""),
      p_approve: String(form.get("decision") ?? "") === "approve",
      p_idempotency_key: key(form),
    },
    "Voto di squadra registrato.",
    "Voto non accettato.",
    game(form),
  );
}

export async function declareBankruptcy(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_declare_bankruptcy",
    {
      p_game_id: game(form),
      p_idempotency_key: key(form),
      p_creditor_user_id: String(form.get("creditor") ?? "") || null,
    },
    "Dichiarazione di fallimento registrata.",
    "Non siamo riusciti a registrare il fallimento.",
    game(form),
  );
}

export async function pauseBirropoly(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate("birropoly_pause", { p_game_id: game(form), p_idempotency_key: key(form) }, "Partita in pausa.", "Non siamo riusciti a mettere in pausa.", game(form));
}

export async function resumeBirropoly(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate("birropoly_resume", { p_game_id: game(form), p_idempotency_key: key(form) }, "Partita ripresa.", "Non siamo riusciti a riprendere.", game(form));
}

export async function concludeBirropoly(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate("birropoly_conclude", { p_game_id: game(form), p_idempotency_key: key(form) }, "Partita conclusa.", "Non siamo riusciti a concludere.", game(form));
}

export async function transferHost(
  _previous: BirropolyActionState,
  form: FormData,
): Promise<BirropolyActionState> {
  return mutate(
    "birropoly_transfer_host",
    {
      p_game_id: game(form),
      p_user_id: String(form.get("user_id") ?? ""),
      p_idempotency_key: key(form),
    },
    "Gestione trasferita.",
    "Trasferimento non riuscito.",
    game(form),
  );
}
