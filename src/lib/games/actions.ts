"use server";

import { revalidatePath } from "next/cache";

import { revalidatePlay } from "@/lib/play/revalidation";

import type { DailyActionState } from "@/lib/daily/actions";
import { zurichWallClockToInstant } from "@/lib/events/time";
import { createClient } from "@/lib/supabase/server";

export type WheelActionState = DailyActionState & { winnerId?: string | null };

const OK = (message: string): DailyActionState => ({ status: "saved", message });
const FAIL = (message: string): DailyActionState => ({ status: "error", message });

function fail(error: { code?: string; message: string }, fallback: string): DailyActionState {
  console.error("[games] action failed", { code: error.code, message: error.message });
  return FAIL(fallback);
}

function refresh(): void {
  revalidatePlay();
  revalidatePath("/admin");
}

function inviteInput(formData: FormData) {
  return {
    p_invitees: [...new Set(formData.getAll("user_id").map(String).filter(Boolean))],
    p_creator_plays: formData.get("plays") === "true",
  };
}

export async function createBet(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const options = [...formData.entries()]
    .filter(([key]) => /^option_\d+$/.test(key))
    .map(([, value]) => String(value).trim())
    .filter(Boolean);
  const instant = zurichWallClockToInstant(String(formData.get("closes_at") ?? ""));

  if (title.length < 3 || options.length < 2 || !instant) {
    return FAIL("Servono un titolo, almeno due opzioni e una chiusura valida.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_bet", {
    p_title: title,
    p_options: options,
    p_closes_at: instant.toISOString(),
    ...inviteInput(formData),
  });

  if (error) return fail(error, "Non siamo riusciti a creare la scommessa.");

  refresh();
  return OK("Scommessa creata. Gli invitati devono accettare.");
}

export async function createWheel(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const prize = Number(formData.get("prize"));

  if (title.length < 3 || !Number.isInteger(prize) || prize < 1) {
    return FAIL("Servono un titolo e una posta in Birre.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_wheel", {
    p_title: title,
    p_prize: prize,
    ...inviteInput(formData),
  });

  if (error) return fail(error, "Non siamo riusciti a creare la ruota.");

  refresh();
  return OK("Ruota creata. Gli invitati devono accettare.");
}

export async function createImpostor(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const prize = Number(formData.get("prize"));

  if (title.length < 3 || !Number.isInteger(prize) || prize < 1 || prize > 100) {
    return FAIL("La posta dell’Impostore deve essere tra 1 e 100 Birre.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_impostor", {
    p_title: title,
    p_prize: prize,
    ...inviteInput(formData),
  });

  if (error) return fail(error, "Non siamo riusciti a creare la partita.");

  refresh();
  return OK("Partita creata. Servono almeno quattro giocatori.");
}

export async function createSecretSanta(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();

  if (title.length < 3) {
    return FAIL("Serve un nome per la partita.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_secret_santa", {
    p_title: title,
    ...inviteInput(formData),
  });

  if (error) return fail(error, "Non siamo riusciti a creare la partita.");

  refresh();
  return OK("Partita creata. Gli invitati devono accettare.");
}

export async function createIntesaVincente(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const prize = Number(formData.get("prize"));

  if (title.length < 3 || !Number.isInteger(prize) || prize < 1 || prize > 100) {
    return FAIL("Il premio dell’Intesa vincente deve essere tra 1 e 100 Birre.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_intesa_vincente", {
    p_title: title,
    p_prize: prize,
    ...inviteInput(formData),
  });

  if (error) return fail(error, "Non siamo riusciti a creare la partita.");

  refresh();
  return OK("Partita creata. Servono almeno tre giocatori.");
}

export async function inviteToGame(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const userIds = [...new Set(formData.getAll("user_id").map(String).filter(Boolean))];

  if (!gameId || userIds.length === 0) return FAIL("Seleziona almeno un membro.");

  const supabase = await createClient();
  for (const userId of userIds) {
    const { error } = await supabase.rpc("invite_to_game", {
      p_game_id: gameId,
      p_user: userId,
    });
    if (error) return fail(error, "Non siamo riusciti a inviare tutti gli inviti.");
  }

  refresh();
  return OK(`Inviti inviati: ${userIds.length}.`);
}

export async function setCreatorPlays(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const plays = formData.get("plays") === "true";
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_creator_plays", {
    p_game_id: gameId,
    p_plays: plays,
  });
  if (error) return fail(error, "Non siamo riusciti ad aggiornare la tua partecipazione.");

  refresh();
  return OK(plays ? "Giochi anche tu." : "Non giochi in questa partita.");
}

export async function respondToInvite(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const accept = String(formData.get("decision") ?? "") === "accept";

  if (!gameId) return FAIL("Invito non valido.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_game_invite", {
    p_game_id: gameId,
    p_accept: accept,
  });

  if (error) return fail(error, "Non siamo riusciti a rispondere all’invito.");

  refresh();
  return OK(accept ? "Invito accettato." : "Invito rifiutato.");
}

export async function removeInvite(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const userId = String(formData.get("user_id") ?? "");

  if (!gameId || !userId) return FAIL("Invito non valido.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_game_invite", {
    p_game_id: gameId,
    p_user: userId,
  });

  if (error) return fail(error, "Non siamo riusciti a rimuovere l’invito.");

  refresh();
  return OK("Invito rimosso: puoi invitare un altro membro.");
}

export async function startGame(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("start_game", { p_game_id: gameId });

  if (error) {
    return fail(error, error.message.includes("pending")
      ? "Ci sono ancora inviti in sospeso."
      : error.message.includes("Birre")
        ? "Non hai abbastanza Birre per la posta."
        : "Non siamo riusciti ad avviare la partita.");
  }

  refresh();
  return OK("Partita iniziata.");
}

export async function cancelGame(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_game", { p_game_id: gameId });

  if (error) return fail(error, "Non siamo riusciti ad annullare la partita.");

  refresh();
  return OK("Partita annullata: le Birre sono state restituite.");
}

export async function voidGame(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_game", { p_game_id: gameId });

  if (error) return fail(error, "Non siamo riusciti ad annullare la partita.");

  refresh();
  return OK("Partita annullata dall’amministrazione: tutto rimborsato.");
}

export async function placeBet(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const option = Number(formData.get("option"));
  const stake = Number(formData.get("stake"));

  if (!gameId || !Number.isInteger(option) || !Number.isInteger(stake) || stake < 1) {
    return FAIL("Puntata non valida.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("place_bet", {
    p_game_id: gameId,
    p_option: option,
    p_stake: stake,
  });

  if (error) {
    return fail(error, error.message.includes("Birre")
      ? "Non hai abbastanza Birre per questa puntata."
      : "Non siamo riusciti a registrare la puntata.");
  }

  refresh();
  return OK("Puntata registrata.");
}

export async function closeBet(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_bet", { p_game_id: gameId });

  if (error) {
    const detail = error.message ?? "";
    if (detail.includes("not open")) {
      return FAIL("La scommessa non è più aperta.");
    }
    if (detail.includes("Only the creator")) {
      return FAIL("Solo chi ha creato la scommessa può chiuderla.");
    }
    return fail(error, "Non siamo riusciti a chiudere le puntate.");
  }

  refresh();
  return OK("Puntate chiuse. Registra il risultato.");
}

export async function recordOutcome(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const refund = decision === "refund";
  const option = refund ? null : Number(decision);

  if (!gameId || (!refund && !Number.isInteger(option))) {
    return FAIL("Risultato non valido.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_bet_outcome", {
    p_game_id: gameId,
    p_option: option,
    p_refund: refund,
  });

  if (error) return fail(error, "Non siamo riusciti a registrare il risultato.");

  refresh();
  return OK(refund ? "Tutte le puntate sono state rimborsate." : "Risultato registrato.");
}

export async function drawWheel(
  _previous: DailyActionState,
  formData: FormData,
): Promise<WheelActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("draw_wheel", { p_game_id: gameId });

  if (error) return fail(error, "Non siamo riusciti a girare la ruota.");

  refresh();
  return {
    status: "saved",
    message: "Ruota girata: il premio è stato assegnato.",
    winnerId: data ?? null,
  };
}

export async function castVote(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const target = String(formData.get("target") ?? "");

  if (!gameId || !target) return FAIL("Voto non valido.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("cast_impostor_vote", {
    p_game_id: gameId,
    p_target: target,
  });

  if (error) return fail(error, "Non siamo riusciti a registrare il voto.");

  refresh();
  return OK("Voto segreto registrato.");
}

export async function closeImpostor(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_impostor", { p_game_id: gameId });

  if (error) {
    return fail(error, error.message.includes("votes")
      ? "Nessun voto valido: la partita non può essere chiusa."
      : "Non siamo riusciti a chiudere la partita.");
  }

  refresh();
  return OK("Voti chiusi: ruoli e risultati sono visibili.");
}

export async function registerSantaAssignment(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const recipient = String(formData.get("recipient") ?? "");

  if (!gameId || !recipient) return FAIL("Regalo non valido.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("register_santa_assignment", {
    p_game_id: gameId,
    p_recipient: recipient,
  });

  if (error) {
    return fail(error, error.message.includes("locked")
      ? "Le assegnazioni sono già bloccate."
      : "Non siamo riusciti a registrare il tuo regalo.");
  }

  refresh();
  return OK("Destinatario registrato: solo tu puoi vederlo.");
}

export async function placeSantaGuess(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const target = String(formData.get("target") ?? "");

  if (!gameId || !target) return FAIL("Indovinello non valido.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("place_santa_guess", {
    p_game_id: gameId,
    p_target: target,
  });

  if (error) return fail(error, "Non siamo riusciti a registrare il tuo indovinello.");

  refresh();
  return OK("Indovinello registrato. Rimane segreto fino alla rivelazione.");
}

export async function closeSecretSanta(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Partita non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_secret_santa", {
    p_game_id: gameId,
  });

  if (error) {
    return fail(error, error.message.includes("Only the creator")
      ? "Solo chi ha creato la partita può chiuderla."
      : "Non siamo riusciti a chiudere la partita.");
  }

  refresh();
  return OK("Risultati rivelati: 50 Birre a chi ha indovinato.");
}

export async function submitIntesaResult(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const outcome = String(formData.get("outcome") ?? "");

  if (!gameId || !["correct", "wrong", "pass"].includes(outcome)) {
    return FAIL("Risposta non valida.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_intesa_result", {
    p_game_id: gameId,
    p_outcome: outcome,
  });

  if (error) {
    return fail(
      error,
      error.message.includes("tempo")
        ? "Il tempo è scaduto: il turno è passato."
        : "Non siamo riusciti a registrare la risposta.",
    );
  }

  refresh();
  return OK("Risposta registrata.");
}

export async function createConfession(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const text = String(formData.get("text") ?? "").trim();

  if (text.length < 3 || text.length > 500) {
    return FAIL("La confessione deve avere tra 3 e 500 caratteri.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_confession", { p_text: text });

  if (error) return fail(error, "Non siamo riusciti a pubblicare la confessione.");

  refresh();
  return OK("Confessione pubblicata in anonimo. Si chiude tra sette giorni.");
}

export async function submitConfessionGuess(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  const target = String(formData.get("target") ?? "");

  if (!gameId || !target) return FAIL("Indovinello non valido.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_confession_guess", {
    p_game_id: gameId,
    p_target: target,
  });

  if (error) {
    if (error.message.includes("Already guessed")) {
      return FAIL("Hai già fatto un tentativo: non puoi indovinare di nuovo.");
    }
    if (error.message.includes("Confession closed")) {
      return FAIL("Questa confessione è chiusa.");
    }
    if (error.message.includes("The author cannot guess")) {
      return FAIL("Non puoi indovinare la tua confessione.");
    }
    if (error.message.includes("Invalid target")) {
      return FAIL("Scegli un altro membro del gruppo.");
    }
    return fail(error, "Non siamo riusciti a registrare il tuo indovinello.");
  }

  refresh();
  const result = data as { correct?: boolean } | null;
  return result?.correct
    ? OK("Esatto! Hai guadagnato 25 🍺.")
    : OK("Sbagliato. L’autore resta segreto.");
}

export async function closeConfession(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const gameId = String(formData.get("game_id") ?? "");
  if (!gameId) return FAIL("Confessione non valida.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_confession", { p_game_id: gameId });

  if (error) {
    return fail(
      error,
      error.message.includes("Only the author")
        ? "Solo chi ha pubblicato la confessione può chiuderla."
        : "Non siamo riusciti a chiudere la confessione.",
    );
  }

  refresh();
  return OK("Confessione chiusa: nessun nuovo tentativo è possibile.");
}
