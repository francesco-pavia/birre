"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";

import { createEvent, updateEvent, type EventFormState } from "@/lib/events/actions";
import { useActionSound } from "@/lib/ui/use-action-sound";

const initialState: EventFormState = { status: "idle" };

export type EventFormValues = {
  id: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
};

type EventFormProps =
  | { mode: "create" }
  | { mode: "edit"; event: EventFormValues };

export function EventForm(props: EventFormProps) {
  const event = props.mode === "edit" ? props.event : null;
  const [state, formAction, pending] = useActionState(
    props.mode === "create" ? createEvent : updateEvent,
    initialState,
  );
  useActionSound(state);

  const [values, setValues] = useState({
    title: event?.title ?? "",
    startsAt: event?.startsAt ?? "",
    endsAt: event?.endsAt ?? "",
    location: event?.location ?? "",
    description: event?.description ?? "",
  });

  function change(key: keyof typeof values) {
    return (input: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = input.target.value;
      setValues((current) => ({ ...current, [key]: value }));
    };
  }

  return (
    <form action={formAction} className="event-form">
      {event ? <input type="hidden" name="eventId" value={event.id} /> : null}

      <label className="field">
        <span>Titolo</span>
        <input
          name="title"
          type="text"
          required
          maxLength={120}
          value={values.title}
          onChange={change("title")}
          placeholder="Cena da Luca, gita al mare…"
        />
      </label>

      <div className="event-form-grid">
        <label className="field">
          <span>Inizio</span>
          <input
            name="starts_at"
            type="datetime-local"
            required
            value={values.startsAt}
            onChange={change("startsAt")}
          />
        </label>

        <label className="field">
          <span>
            Fine <small>(facoltativa)</small>
          </span>
          <input
            name="ends_at"
            type="datetime-local"
            value={values.endsAt}
            onChange={change("endsAt")}
          />
        </label>
      </div>

      <p className="field-hint">
        Orari italiani. La fine serve per gite e viaggi di più giorni.
      </p>

      <label className="field">
        <span>
          Luogo <small>(facoltativo)</small>
        </span>
        <input
          name="location"
          type="text"
          maxLength={200}
          value={values.location}
          onChange={change("location")}
          placeholder="Navigli, Milano"
        />
      </label>

      <label className="field">
        <span>
          Descrizione <small>(facoltativa)</small>
        </span>
        <textarea
          name="description"
          maxLength={2000}
          rows={5}
          value={values.description}
          onChange={change("description")}
          placeholder="Cosa facciamo, cosa portare, a che ora ci troviamo…"
        />
      </label>

      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : null}

      <div className="event-form-actions">
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending
            ? "Salvataggio…"
            : event
              ? "Salva modifiche"
              : "Crea evento"}
        </button>
        <Link
          className="button button-outline"
          href={event ? `/events/${event.id}` : "/events"}
        >
          Annulla
        </Link>
      </div>
    </form>
  );
}
