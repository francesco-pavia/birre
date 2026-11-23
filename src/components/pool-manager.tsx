"use client";

import { useActionState } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { editPoolEntry, withdrawPoolEntry } from "@/lib/pool/actions";
import type { PoolEntryView } from "@/lib/pool/data";
import { SectionHeading } from "@/components/ui";

const INITIAL: DailyActionState = { status: "idle" };

const KIND_LABELS: Record<string, string> = {
  poll: "Sondaggio",
  photo: "Foto del giorno",
  custom: "Sfida del giorno",
  head_to_head: "Testa a testa",
  within_team: "Dentro la squadra",
};

function StateMessage({ state }: { state: DailyActionState }) {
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

export function EditableEntry({ entry }: { entry: PoolEntryView }) {
  const [editState, editAction, editPending] = useActionState(editPoolEntry, INITIAL);
  const [withdrawState, withdrawAction, withdrawPending] = useActionState(
    withdrawPoolEntry,
    INITIAL,
  );
  const locked = entry.drawnCycle !== null;
  const withdrawn = entry.status === "withdrawn";
  const canEdit = !locked && !withdrawn && !entry.photo;

  return (
    <li className="pool-manage-item">
      <div className="pool-manage-copy">
        <strong>{entry.label}</strong>
        <small>
          {KIND_LABELS[entry.kind] ?? entry.kind}
          {withdrawn ? " · ritirata" : locked ? " · sorteggiata, non modificabile" : " · nel pool"}
        </small>
      </div>

      {canEdit ? (
        <details className="pool-edit">
          <summary>Modifica</summary>
          <form action={editAction} className="form-stack">
            <input type="hidden" name="entry_id" value={entry.id} />
            <input type="hidden" name="source" value={entry.source} />
            <input type="hidden" name="kind" value={entry.kind} />
            <input type="hidden" name="form" value={entry.form ?? "task"} />
            <label className="field">
              <span>{entry.kind === "poll" ? "Domanda" : "Obiettivo"}</span>
              <input name="label" defaultValue={entry.label} required minLength={5} maxLength={140} />
            </label>
            {entry.kind === "poll" ? (
              (entry.options ?? []).map((option, index) => (
                <label className="field" key={index}>
                  <span>Opzione {index + 1}</span>
                  <input name={`option_${index + 1}`} defaultValue={option} />
                </label>
              ))
            ) : entry.kind === "custom" ? (
              <>
                <label className="field">
                  <span>Unità di misura</span>
                  <input name="unit" defaultValue={entry.unit ?? ""} maxLength={20} />
                </label>
                <label className="field">
                  <span>Obiettivo numerico</span>
                  <input name="target" type="number" step="any" defaultValue={entry.target ?? ""} />
                </label>
                <label className="field">
                  <span>Ricompensa</span>
                  <select name="reward" defaultValue={String(entry.reward ?? 50)}>
                    <option value="25">25 Birre</option>
                    <option value="50">50 Birre</option>
                    <option value="100">100 Birre</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span>Unità di misura</span>
                  <input name="unit" defaultValue={entry.unit ?? ""} maxLength={20} />
                </label>
                {entry.kind === "within_team" ? (
                  <>
                    <label className="field">
                      <span>Obiettivo numerico</span>
                      <input name="target" type="number" step="any" defaultValue={entry.target ?? ""} />
                    </label>
                    <label className="checkbox-field">
                      <input type="checkbox" name="require_all" defaultChecked={entry.requireAllMembers} />
                      <span>Deve contribuire ogni membro</span>
                    </label>
                  </>
                ) : null}
              </>
            )}
            <button className="button button-outline" type="submit" disabled={editPending}>
              {editPending ? "Salvo…" : "Salva modifica"}
            </button>
            <StateMessage state={editState} />
          </form>
        </details>
      ) : null}

      {!locked && !withdrawn ? (
        <form action={withdrawAction}>
          <input type="hidden" name="entry_id" value={entry.id} />
          <input type="hidden" name="source" value={entry.source} />
          <button className="text-link danger" type="submit" disabled={withdrawPending}>
            {withdrawPending ? "Ritiro…" : entry.photo ? "Ritira e rimanda" : "Ritira"}
          </button>
          <StateMessage state={withdrawState} />
        </form>
      ) : null}
    </li>
  );
}

export function MyPoolPanel({ entries }: { entries: PoolEntryView[] }) {
  if (entries.length === 0) return null;

  return (
    <section className="play-section">
      <SectionHeading eyebrow="POOL" title="Le tue proposte" />
      <p className="muted section-description">
        Modificale o ritirale prima del primo sorteggio. Dopo essere state scelte restano bloccate.
      </p>
      <ul className="review-list">
        {entries.map((entry) => (
          <EditableEntry key={`${entry.source}-${entry.id}`} entry={entry} />
        ))}
      </ul>
    </section>
  );
}

function AdminEntryRow({ entry }: { entry: PoolEntryView }) {
  const [state, action, pending] = useActionState(withdrawPoolEntry, INITIAL);

  return (
    <li className="review-item">
      <div className="review-copy">
        <strong>{entry.label}</strong>
        <small>
          {KIND_LABELS[entry.kind] ?? entry.kind} · {entry.author ?? "Membro"}
          {entry.drawnCycle !== null ? " · già sorteggiata" : ""}
        </small>
      </div>
      {entry.status === "active" ? (
        <form action={action}>
          <input type="hidden" name="entry_id" value={entry.id} />
          <input type="hidden" name="source" value={entry.source} />
          <input type="hidden" name="as_admin" value="on" />
          <button className="button button-outline" type="submit" disabled={pending}>
            {pending ? "Rimozione…" : "Rimuovi dal pool"}
          </button>
          <StateMessage state={state} />
        </form>
      ) : (
        <small>Ritirata</small>
      )}
    </li>
  );
}

export function AdminPoolPanel({ entries }: { entries: PoolEntryView[] }) {
  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="POOL" title="Proposte nel pool" />
      <p className="panel-subtitle">
        {entries.length === 0
          ? "Nessuna proposta nel pool."
          : "Rimuovi una proposta dalle estrazioni future. La storia delle attività già scelte non cambia. Non puoi rimuovere l’ultima proposta di un tipo."}
      </p>
      {entries.length > 0 ? (
        <ul className="review-list">
          {entries.map((entry) => (
            <AdminEntryRow key={`${entry.source}-${entry.id}`} entry={entry} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
