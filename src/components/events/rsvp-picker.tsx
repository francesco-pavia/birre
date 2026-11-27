"use client";

import { useActionState } from "react";

import { setRsvp, type RsvpState } from "@/lib/events/actions";
import { RSVP_GROUPS, RSVP_LABELS } from "@/lib/events/format";
import type { RsvpStatus } from "@/lib/supabase/database.types";
import { useActionSound } from "@/lib/ui/use-action-sound";

const initialState: RsvpState = { status: "idle" };

type RsvpPickerProps = {
  eventId: string;
  ownStatus: RsvpStatus | null;
  closed: boolean;
};

export function RsvpPicker({ eventId, ownStatus, closed }: RsvpPickerProps) {
  const [state, formAction, pending] = useActionState(setRsvp, initialState);
  useActionSound(state);

  if (closed) {
    return (
      <p className="event-self-rsvp">
        La tua risposta:{" "}
        <span className={`rsvp-badge rsvp-${ownStatus ?? "none"}`}>
          {ownStatus ? RSVP_LABELS[ownStatus] : "Nessuna"}
        </span>
      </p>
    );
  }

  return (
    <form action={formAction} className="rsvp-form">
      <input type="hidden" name="eventId" value={eventId} />
      <span className="rsvp-form-label">La tua risposta</span>

      <div className="rsvp-options" role="group" aria-label="La tua risposta">
        {RSVP_GROUPS.map((group) => (
          <button
            key={group.status}
            className="rsvp-option"
            type="submit"
            name="status"
            value={group.status}
            aria-pressed={ownStatus === group.status}
            disabled={pending}
          >
            {group.label}
          </button>
        ))}
      </div>

      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : (
        <p className="rsvp-form-note">
          {pending
            ? "Salvataggio…"
            : "Puoi cambiare risposta fino alla fine dell'evento."}
        </p>
      )}
    </form>
  );
}
