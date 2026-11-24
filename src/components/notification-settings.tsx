"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import {
  removePushSubscription,
  saveNotificationPreferences,
  savePushSubscription,
} from "@/lib/notifications/actions";
import type { NotificationPreferences } from "@/lib/notifications/data";

const INITIAL: DailyActionState = { status: "idle" };

type DeviceStatus = "checking" | "off" | "on" | "unsupported" | "blocked";

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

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
  vapidPublicKey,
  preferences,
}: {
  vapidPublicKey: string | null;
  preferences: NotificationPreferences;
}) {
  const [prefsState, prefsAction, prefsPending] = useActionState(
    saveNotificationPreferences,
    INITIAL,
  );
  const [device, setDevice] = useState<DeviceStatus>("checking");
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function read() {
      if (
        typeof Notification === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        if (!cancelled) setDevice("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setDevice("blocked");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (!cancelled) setDevice(subscription ? "on" : "off");
      } catch {
        if (!cancelled) setDevice("off");
      }
    }

    void read();
    return () => {
      cancelled = true;
    };
  }, []);

  function enable() {
    setResult(null);
    if (!vapidPublicKey) {
      setResult("Le notifiche non sono configurate su questo server.");
      return;
    }
    if (typeof Notification === "undefined") {
      setResult("Questo browser non supporta le notifiche.");
      return;
    }

    void (async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setDevice(permission === "denied" ? "blocked" : "off");
          setResult("Autorizzazione alle notifiche non concessa.");
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
        startTransition(async () => {
          const saved = await savePushSubscription(JSON.stringify(subscription));
          setResult(saved.message ?? null);
          setDevice(saved.ok ? "on" : "off");
        });
      } catch {
        setDevice("off");
        setResult("Non siamo riusciti ad attivare le notifiche su questo dispositivo.");
      }
    })();
  }

  function disable() {
    setResult(null);
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) await subscription.unsubscribe();
      } catch {
        // Removing the server-side subscription still stops delivery.
      }
      startTransition(async () => {
        const removed = await removePushSubscription();
        setResult(removed.message ?? null);
        setDevice(removed.ok ? "off" : "on");
      });
    })();
  }

  const statusLabel =
    device === "on"
      ? "Attive su questo dispositivo"
      : device === "blocked"
        ? "Bloccate dal browser"
        : device === "unsupported"
          ? "Non supportate da questo browser"
          : device === "checking"
            ? "Verifica in corso…"
            : "Non attive su questo dispositivo";

  return (
    <div className="settings-subsection">
      <h3>Notifiche push</h3>
      <p className="daily-footnote">
        Scegli e salva almeno una categoria. Puoi attivare le notifiche su ogni
        dispositivo: le preferenze valgono per tutto il gruppo e restano private.
      </p>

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

      <div className="notification-device">
        <span>{statusLabel}</span>
        {device === "on" ? (
          <button className="text-link danger" type="button" onClick={disable} disabled={pending}>
            Disattiva
          </button>
        ) : (
          <button
            className="text-link"
            type="button"
            onClick={enable}
            disabled={pending || device === "blocked" || device === "unsupported"}
          >
            Attiva notifiche
          </button>
        )}
        {result ? (
          <p className="auth-note" role="status">
            {result}
          </p>
        ) : null}
        <p className="daily-footnote">
          Su iPhone le notifiche arrivano solo se hai aggiunto Birre Calde alla
          schermata Home. L’app funziona solo online.
        </p>
      </div>
    </div>
  );
}
