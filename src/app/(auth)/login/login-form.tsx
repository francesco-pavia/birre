"use client";

import { useActionState } from "react";

import { requestMagicLink, type LoginState } from "./actions";

const initialState: LoginState = { status: "idle" };

export function LoginForm({ next, invite }: { next: string; invite: string | null }) {
  const [state, formAction, pending] = useActionState(requestMagicLink, initialState);

  if (state.status === "sent") {
    return (
      <div className="auth-success" role="status">
        <span className="auth-success-mark" aria-hidden="true">
          ✳
        </span>
        <h2>Controlla la posta</h2>
        <p>
          Ti abbiamo inviato un link di accesso. Aprilo dal telefono o dal computer e
          premi il pulsante per entrare in Birre Calde. Se non lo trovi, controlla
          anche lo spam.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="auth-form">
      <input type="hidden" name="next" value={next} />
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}

      <label className="field">
        <span>Email</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          placeholder="tu@email.it"
        />
      </label>

      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : null}

      <button className="button button-dark full-width" type="submit" disabled={pending}>
        {pending ? "Invio in corso…" : "Invia il link di accesso"}
      </button>

      <p className="auth-note">
        Useremo solo la tua email per farti entrare. Nessuna password da ricordare.
      </p>
    </form>
  );
}
