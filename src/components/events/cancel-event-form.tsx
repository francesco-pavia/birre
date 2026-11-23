"use client";

import { ConfirmAction } from "@/components/confirm-action";
import { cancelEvent, type EventFormState } from "@/lib/events/actions";

const initialState: EventFormState = { status: "idle" };

export function CancelEventForm({ eventId }: { eventId: string }) {
  return (
    <ConfirmAction
      action={cancelEvent}
      initial={initialState}
      label="Annulla evento"
      confirmLabel="Annulla evento"
      description="Annullare questo evento? Sparirà per tutti i membri e non potrà essere recuperato."
      fields={{ eventId }}
      className="button button-danger"
      successStatuses={["idle"]}
    />
  );
}
