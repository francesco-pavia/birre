"use client";

import { useEffect, useActionState, useRef, useState, type FormEvent } from "react";

import { celebrateBirre } from "@/lib/ui/birre-reward";

import { adjustMemberBirre, type MutationState } from "./actions";

const INITIAL: MutationState = { status: "idle" };

type AdjustableMember = {
  userId: string;
  displayName: string;
  isSelf: boolean;
};

export function AdminBirreAdjustment({ members }: { members: AdjustableMember[] }) {
  const [state, action, pending] = useActionState(adjustMemberBirre, INITIAL);
  const [userId, setUserId] = useState(members[0]?.userId ?? "");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const appliedAdjustment = useRef<{ userId: string; amount: number } | null>(null);
  const celebratedState = useRef<MutationState | null>(null);

  useEffect(() => {
    if (celebratedState.current === state) return;
    celebratedState.current = state;
    if (state.status !== "success") return;
    const applied = appliedAdjustment.current;
    if (applied && members.find((member) => member.userId === applied.userId)?.isSelf) {
      celebrateBirre({ amount: applied.amount, reason: "admin_adjustment" });
    }
  }, [state, members]);

  const parsed = Number(amount);
  const valid =
    Boolean(userId) &&
    /^-?\d+$/.test(amount.trim()) &&
    Number.isSafeInteger(parsed) &&
    parsed !== 0 &&
    Math.abs(parsed) <= 1000000;
  const selected = members.find((member) => member.userId === userId);
  const isSubtraction = parsed < 0;

  function openConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!valid) {
      setFormError("Inserisci un numero intero diverso da zero (massimo 1.000.000).");
      return;
    }
    dialogRef.current?.showModal();
  }

  function confirm() {
    dialogRef.current?.close();
    const data = new FormData();
    data.set("userId", userId);
    data.set("amount", amount.trim());
    data.set("note", note);
    appliedAdjustment.current = { userId, amount: parsed };
    void action(data);
  }

  return (
    <section className="panel admin-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">BIRRE</span>
          <h2>Modifica saldo</h2>
        </div>
      </div>
      <p className="panel-subtitle">
        Aggiungi o sottrai Birre a qualsiasi membro attivo, incluso te stesso. Ogni
        modifica resta nella cronologia privata del membro.
      </p>

      <form onSubmit={openConfirm} className="form-stack">
        <label className="field">
          <span>Membro</span>
          <select value={userId} onChange={(event) => setUserId(event.target.value)}>
            {members.map((member) => (
              <option value={member.userId} key={member.userId}>
                {member.displayName}
                {member.isSelf ? " (tu)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Birre (usa il meno per sottrarre)</span>
          <input
            type="number"
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="es. 25 oppure -10"
            required
          />
        </label>
        <label className="field">
          <span>Motivo (facoltativo)</span>
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={200}
            placeholder="es. Recupero scommessa"
          />
        </label>
        <button className="button button-dark" type="submit" disabled={pending || !valid}>
          Continua
        </button>
      </form>

      {formError ? (
        <p className="auth-alert" role="alert">
          {formError}
        </p>
      ) : null}
      {state.status !== "idle" && state.message ? (
        <p className={state.status === "error" ? "auth-alert" : "auth-note"} role={state.status === "error" ? "alert" : "status"}>
          {state.message}
        </p>
      ) : null}

      <dialog className="confirm-dialog" ref={dialogRef} aria-labelledby="adjust-title">
        <h2 id="adjust-title">Conferma modifica</h2>
        <p>
          {isSubtraction ? "Sottrarre" : "Aggiungere"}{" "}
          <strong>{Math.abs(parsed)} 🍺</strong> {isSubtraction ? "da" : "a"}{" "}
          {selected?.displayName ?? "questo membro"}?
          {note.trim() ? ` Motivo: ${note.trim()}.` : ""}
        </p>
        <div className="review-buttons">
          <button
            className="button button-outline"
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
          >
            Annulla
          </button>
          <button className="button button-danger" type="button" onClick={confirm}>
            Conferma
          </button>
        </div>
      </dialog>
    </section>
  );
}
