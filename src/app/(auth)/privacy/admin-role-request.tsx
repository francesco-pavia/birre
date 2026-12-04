"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { playSound } from "@/lib/ui/sound-effects";

import { requestAdminRole, type AdminRoleRequestState } from "./actions";

const INITIAL: AdminRoleRequestState = { status: "idle" };

/** Hidden at the bottom of the notice: only someone who reads this far finds it. */
export function AdminRoleRequest() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(requestAdminRole, INITIAL);
  const announced = useRef<AdminRoleRequestState | null>(null);

  useEffect(() => {
    if (announced.current === state) return;
    announced.current = state;
    if (state.status !== "idle") playSound();
  }, [state]);

  return (
    <div className="privacy-secret">
      <button
        className="privacy-secret-trigger"
        type="button"
        aria-label="Un piccolo segreto per chi arriva fino in fondo"
        aria-expanded={open}
        onClick={() => {
          playSound();
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">🍺</span>
      </button>
      {open ? (
        <div className="privacy-secret-panel">
          <p>
            Sei arrivato fino in fondo. Se vuoi, puoi chiedere di diventare{" "}
            <strong>Salsicciaro Maggiore</strong>. La richiesta non cambia il tuo
            ruolo: decide chi gestisce il gruppo.
          </p>
          <form action={action}>
            <label htmlFor="admin-role-note">
              Perché? (facoltativo, massimo 200 caratteri)
            </label>
            <textarea
              id="admin-role-note"
              name="note"
              rows={3}
              maxLength={200}
              placeholder="Scrivi qui quello che vuoi far sapere…"
            />
            <button className="button button-outline" type="submit" disabled={pending}>
              {pending ? "Invio…" : "Invia la richiesta"}
            </button>
          </form>
          {state.status !== "idle" && state.message ? (
            <p className={state.status === "error" ? "auth-alert" : "auth-note"} role={state.status === "error" ? "alert" : "status"}>
              {state.message}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
