"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireMember } from "@/lib/auth/identity";
import type { RsvpStatus } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { isEventId } from "./ids";
import { zurichWallClockToInstant } from "./time";

export type EventFormState = {
  status: "idle" | "error";
  message?: string;
};

export type RsvpState = {
  status: "idle" | "error";
  message?: string;
};

export type CheckInState = {
  status: "idle" | "success" | "error";
  message?: string;
  reward?: number;
};

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 2000;
const LOCATION_MAX = 200;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const RSVP_VALUES: readonly RsvpStatus[] = ["going", "maybe", "cant_go"];

function isRsvpStatus(value: string): value is RsvpStatus {
  return (RSVP_VALUES as readonly string[]).includes(value);
}

type EventInput = {
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
};

type ParsedInput = { input: EventInput } | { error: string };

function readText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function readEventId(formData: FormData): string | null {
  const eventId = readText(formData, "eventId");
  return isEventId(eventId) ? eventId : null;
}

function messageForEventError(error: { message?: string; code?: string } | null): string {
  const message = error?.message ?? "";

  if (error?.code === "P0002" || message.includes("Event not found")) {
    return "Evento non trovato.";
  }

  if (
    error?.code === "42501" ||
    message.includes("row-level security") ||
    message.includes("Active member required")
  ) {
    return "Non hai i permessi per questa operazione.";
  }

  return "Operazione non riuscita. Riprova.";
}

/**
 * Validate the shared create/edit form. Values never come back from the client
 * as timestamps: they are wall-clock strings interpreted in Europe/Zurich, and
 * the organizer is always derived from the session, never from the form.
 */
function readEventInput(formData: FormData): ParsedInput {
  const title = readText(formData, "title").trim().replace(/\s+/g, " ");
  if (title.length < 1 || title.length > TITLE_MAX) {
    return { error: `Il titolo deve avere tra 1 e ${TITLE_MAX} caratteri.` };
  }

  const description = readText(formData, "description").trim();
  if (description.length > DESCRIPTION_MAX) {
    return { error: `La descrizione può avere al massimo ${DESCRIPTION_MAX} caratteri.` };
  }

  const location = readText(formData, "location").trim().replace(/\s+/g, " ");
  if (location.length > LOCATION_MAX) {
    return { error: `Il luogo può avere al massimo ${LOCATION_MAX} caratteri.` };
  }

  const startsAt = zurichWallClockToInstant(readText(formData, "starts_at"));
  if (!startsAt) {
    return { error: "Inserisci una data e un'ora di inizio valide." };
  }

  const endsAtRaw = readText(formData, "ends_at").trim();
  const endsAt = endsAtRaw.length > 0 ? zurichWallClockToInstant(endsAtRaw) : null;

  if (endsAtRaw.length > 0 && !endsAt) {
    return { error: "Inserisci una data e un'ora di fine valide." };
  }

  if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
    return { error: "La fine deve essere successiva all'inizio." };
  }

  const visibleUntil = endsAt ?? startsAt;
  if (visibleUntil.getTime() < Date.now() - THIRTY_DAYS_MS) {
    return {
      error: "La data è troppo nel passato: gli eventi restano visibili per 30 giorni.",
    };
  }

  return {
    input: {
      title,
      description: description.length > 0 ? description : null,
      location: location.length > 0 ? location : null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
    },
  };
}

export async function createEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  await requireMember();

  const parsed = readEventInput(formData);
  if ("error" in parsed) return { status: "error", message: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .insert(parsed.input)
    .select("id")
    .single();

  if (error) return { status: "error", message: messageForEventError(error) };

  revalidatePath("/events");
  redirect(`/events/${data.id}`);
}

export async function updateEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  await requireMember();

  const eventId = readEventId(formData);
  if (!eventId) return { status: "error", message: "Evento non valido." };

  const parsed = readEventInput(formData);
  if ("error" in parsed) return { status: "error", message: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .update(parsed.input)
    .eq("id", eventId)
    .select("id")
    .maybeSingle();

  if (error) return { status: "error", message: messageForEventError(error) };
  if (!data) return { status: "error", message: "Evento non trovato o non modificabile." };

  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  redirect(`/events/${eventId}`);
}

/**
 * Cancelling is a soft delete that only the security-definer function may
 * perform: a direct UPDATE to cancelled_at would fail the SELECT policy.
 */
export async function cancelEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  await requireMember();

  const eventId = readEventId(formData);
  if (!eventId) return { status: "error", message: "Evento non valido." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_event", { p_event_id: eventId });

  if (error) return { status: "error", message: messageForEventError(error) };

  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  redirect("/events");
}

/**
 * One row per member and event. Upserting keeps the write atomic when two
 * answers race, and RLS checks both the insert and the conflicting update:
 * the member can only write their own row, only before the event ends.
 */
export async function setRsvp(
  _previous: RsvpState,
  formData: FormData,
): Promise<RsvpState> {
  const identity = await requireMember();

  const eventId = readEventId(formData);
  if (!eventId) return { status: "error", message: "Evento non valido." };

  const status = readText(formData, "status");
  if (!isRsvpStatus(status)) {
    return { status: "error", message: "Risposta non valida." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("event_responses").upsert(
    { event_id: eventId, user_id: identity.userId, status },
    { onConflict: "event_id,user_id" },
  );

  if (error) {
    const denied =
      error.code === "42501" || error.message.includes("row-level security");

    return {
      status: "error",
      message: denied
        ? "Non puoi più rispondere a questo evento."
        : "Non è stato possibile salvare la risposta. Riprova.",
    };
  }

  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  return { status: "idle" };
}

/** Shared-code check-in: awards 25 Birre once, server-side. */
export async function checkInToEvent(
  _previous: CheckInState,
  formData: FormData,
): Promise<CheckInState> {
  await requireMember();

  const eventId = readEventId(formData);
  if (!eventId) return { status: "error", message: "Evento non valido." };

  const code = readText(formData, "code").trim();
  if (!code || code.length > 64) {
    return { status: "error", message: "Inserisci un codice valido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in_to_event", {
    p_event_id: eventId,
    p_code: code,
  });

  if (error) {
    const message = error.message ?? "";
    if (message.includes("Codice non valido")) {
      return { status: "error", message: "Codice non valido." };
    }
    if (message.includes("Check-in non disponibile")) {
      return {
        status: "error",
        message: "Il check-in è disponibile solo mentre l’evento è in corso.",
      };
    }
    return { status: "error", message: "Check-in non riuscito. Riprova." };
  }

  const result = data as { reward?: number; already?: boolean } | null;
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/events");
  revalidatePath("/ranking");
  revalidatePath("/profile");

  return {
    status: "success",
    message: result?.already ? "Eri già presente." : "Check-in effettuato: +25 🍺",
    reward: result?.reward ?? 0,
  };
}

/** Called when a member opens the Eventi section, to clear its badge. */
export async function markEventsSeen(): Promise<void> {
  const identity = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("section_reads").upsert({
    user_id: identity.userId,
    section: "events",
    read_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[events] read marker failed", { code: error.code, message: error.message });
    return;
  }
  revalidatePath("/events");
}
