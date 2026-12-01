"use client";

import { useActionState, useState, type ReactNode } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { createBet } from "@/lib/games/actions";
import { formatBirre } from "@/lib/scoring/format";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };
const MAX_OPTIONS = 12;

export function BetCreateForm({
  balance,
  children,
}: {
  balance: number;
  children: ReactNode;
}) {
  const [state, action, pending] = useActionState(createBet, INITIAL);
  useActionSound(state);
  const [options, setOptions] = useState<string[]>(["", ""]);

  return (
    <form action={action} className="form-stack">
      <label className="field">
        <span>Domanda</span>
        <input name="title" required minLength={3} maxLength={140} />
      </label>

      {options.map((value, index) => (
        <div className="bet-option-row" key={index}>
          <label className="field">
            <span>Opzione {index + 1}</span>
            <input
              name={`option_${index + 1}`}
              value={value}
              onChange={(event) =>
                setOptions((current) =>
                  current.map((option, position) =>
                    position === index ? event.target.value : option,
                  ),
                )
              }
              required
              maxLength={80}
            />
          </label>
          {options.length > 2 ? (
            <button
              className="text-link danger"
              type="button"
              onClick={() => setOptions((current) => current.filter((_, position) => position !== index))}
              aria-label={`Rimuovi opzione ${index + 1}`}
            >
              ✕
            </button>
          ) : null}
        </div>
      ))}

      {options.length < MAX_OPTIONS ? (
        <button
          className="text-link"
          type="button"
          onClick={() => setOptions((current) => [...current, ""])}
        >
          ＋ Aggiungi opzione
        </button>
      ) : null}

      <label className="field">
        <span>Chiusura (Zurigo)</span>
        <input name="closes_at" type="datetime-local" required />
      </label>
      <p className="daily-footnote">Saldo del mese: {formatBirre(balance)}.</p>

      {children}

      <button className="button button-dark" type="submit" disabled={pending}>
        {pending ? "Creo…" : "Crea la scommessa"}
      </button>
      {state.status === "error" ? (
        <p className="auth-alert" role="alert">{state.message}</p>
      ) : null}
      {state.status === "saved" ? (
        <p className="auth-note" role="status">{state.message}</p>
      ) : null}
    </form>
  );
}
