"use client";

import { useActionState } from "react";

import { cancelEvent, type EventFormState } from "@/lib/events/actions";

const initialState: EventFormState = { status: "idle" };

export function CancelEventForm({ eventId }: { eventId: string }) {
  const [state, formAction, pending] = useActionState(cancelEvent, initialState);

  return (
    <form
      action={formAction}
      className="cancel-event-form"
      onSubmit={(submitEvent) => {
        const confirmed = window.confirm(
          "Annullare questo evento? Sparirà per tutti i membri e non potrà essere recuperato.",
        );
        if (!confirmed) submitEvent.preventDefault();
      }}
    >
      <input type="hidden" name="eventId" value={eventId} />
      <button className="button button-danger" type="submit" disabled={pending}>
        {pending ? "Annullamento…" : "Annulla evento"}
      </button>
      {state.status === "error" ? (
        <p className="event-action-error" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
