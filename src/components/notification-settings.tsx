"use client";

import { useActionState } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { saveNotificationPreferences } from "@/lib/notifications/actions";
import type { NotificationPreferences } from "@/lib/notifications/data";

const INITIAL: DailyActionState = { status: "idle" };

const CATEGORIES: { name: keyof NotificationPreferences; label: string; hint: string }[] = [
  {
    name: "games",
    label: "Giochi e attività",
    hint: "Inviti, partite, attività del giorno e sfide settimanali.",
  },
  {
    name: "events",
    label: "Eventi",
    hint: "Nuovi eventi, modifiche, annullamenti e risposte.",
  },
  {
    name: "season",
    label: "Nuova stagione",
    hint: "Il primo giorno di ogni mese.",
  },
  {
    name: "week",
    label: "Nuova settimana",
    hint: "Il lunedì, con il sorteggio delle squadre.",
  },
];

function Message({ state }: { state: DailyActionState }) {
  if (state.status === "error") {
    return (
      <p className="auth-alert" role="alert">
        {state.message}
      </p>
    );
  }
  if (state.status === "saved") {
    return (
      <p className="auth-note" role="status">
        {state.message}
      </p>
    );
  }
  return null;
}

export function NotificationSettings({
  preferences,
}: {
  preferences: NotificationPreferences;
}) {
  const [prefsState, prefsAction, prefsPending] = useActionState(
    saveNotificationPreferences,
    INITIAL,
  );

  return (
    <div className="settings-subsection">
      <h3>Notifiche push</h3>

      <form action={prefsAction} className="form-stack">
        {CATEGORIES.map((category) => (
          <label className="checkbox-field" key={category.name}>
            <input
              type="checkbox"
              name={category.name}
              defaultChecked={preferences[category.name]}
            />
            <span>
              <strong>{category.label}</strong>
              <small>{category.hint}</small>
            </span>
          </label>
        ))}
        <button className="button button-outline" type="submit" disabled={prefsPending}>
          {prefsPending ? "Salvo…" : "Salva preferenze"}
        </button>
        <Message state={prefsState} />
      </form>

      <p className="daily-footnote">
        Su iPhone le notifiche arrivano solo se hai aggiunto Birre Calde alla
        schermata Home. L’app funziona solo online.
      </p>
    </div>
  );
}
