"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function subscribeToConnection(callback: () => void) {
  window.addEventListener("offline", callback);
  window.addEventListener("online", callback);
  return () => {
    window.removeEventListener("offline", callback);
    window.removeEventListener("online", callback);
  };
}

function isOffline() {
  return !navigator.onLine;
}

/** Registers the offline shell and surfaces reconnect/update state. */
export function ServiceWorker() {
  const offline = useSyncExternalStore(subscribeToConnection, isOffline, () => false);
  const [update, setUpdate] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js")
      .then((result) => {
        if (!navigator.serviceWorker.controller) return;

        result.addEventListener("updatefound", () => {
          const worker = result.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed") setUpdate(true);
          });
        });
      })
      .catch(() => {
        // The app works without a service worker; ignore registration errors.
      });
  }, []);

  return (
    <>
      {offline ? (
        <div className="connection-banner" role="status">
          Nessuna connessione · ricarica quando la rete torna
        </div>
      ) : null}
      {update ? (
        <div className="connection-banner update-banner" role="status">
          Nuova versione disponibile
          <button type="button" onClick={() => window.location.reload()}>
            Ricarica
          </button>
        </div>
      ) : null}
    </>
  );
}
