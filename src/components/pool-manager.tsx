"use client";

import Link from "next/link";
import { useActionState } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { editPoolEntry, erasePoolEntry, withdrawPoolEntry } from "@/lib/pool/actions";
import type { PoolEntryView } from "@/lib/pool/data";
import { ConfirmAction } from "@/components/confirm-action";
import { SectionHeading } from "@/components/ui";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

const KIND_LABELS: Record<string, string> = {
  poll: "Sondaggio",
  photo: "Foto del giorno",
  custom: "Sfida del giorno",
  head_to_head: "Testa a testa",
  within_team: "All'interno della squadra",
};

function StateMessage({ state }: { state: DailyActionState }) {
  useActionSound(state);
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

function poolStatus(entry: PoolEntryView): "active" | "drawn" | "withdrawn" {
  if (entry.status === "withdrawn") return "withdrawn";
  if (entry.drawnCycle !== null) return "drawn";
  return "active";
}

function entryMeta(entry: PoolEntryView): string {
  const parts: string[] = [];
  if (entry.kind === "poll" && entry.options?.length) {
    parts.push(`${entry.options.length} opzioni`);
  }
  if (entry.photo) parts.push("Con immagine");
  if (entry.reward) parts.push(`${entry.reward} Birre`);
  if (entry.target !== null) {
    parts.push(`Obiettivo ${entry.target}${entry.unit ? ` ${entry.unit}` : ""}`);
  }
  if (entry.requireAllMembers) parts.push("Contributo di tutti");
  return parts.join(" · ");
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
  const meta = entryMeta(entry);

  return (
    <li className="pool-entry">
      <div className="pool-entry-head">
        <div className="pool-entry-copy">
          <span className="pool-entry-kind">{KIND_LABELS[entry.kind] ?? entry.kind}</span>
          <strong>{entry.label}</strong>
          {meta ? <small>{meta}</small> : null}
        </div>
        {entry.photoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            className="pool-entry-thumb"
            src={entry.photoUrl}
            alt={
              entry.kind === "meme"
                ? "Anteprima del template meme proposto"
                : "Anteprima della foto proposta"
            }
          />
        ) : entry.photo ? (
          <span className="pool-entry-thumb pool-entry-thumb-missing">
            Immagine rimossa
          </span>
        ) : null}
      </div>
      <div className="pool-entry-actions">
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
                      <option value="25">25 🍺</option>
                      <option value="50">50 🍺</option>
                      <option value="100">100 🍺</option>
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
      </div>
    </li>
  );
}

export function MyPoolPanel({ entries }: { entries: PoolEntryView[] }) {
  const groups = [
    {
      key: "active",
      title: "Nel pool",
      hint: "Puoi ancora modificarle o ritirarle.",
      items: entries.filter((entry) => poolStatus(entry) === "active"),
    },
    {
      key: "drawn",
      title: "Sorteggiate",
      hint: "Bloccate, ma tornano in estrazione quando tutte le rimanenti nel pool vengono estratte.",
      items: entries.filter((entry) => poolStatus(entry) === "drawn"),
    },
    {
      key: "withdrawn",
      title: "Ritirate",
      hint: "Non partecipano più alle estrazioni.",
      items: entries.filter((entry) => poolStatus(entry) === "withdrawn"),
    },
  ].filter((group) => group.items.length > 0);

  if (groups.length === 0) {
    return (
      <section className="play-section pool-section">
        <div className="empty-pool">
          <span aria-hidden="true">✎</span>
          <p>
            <strong>Non hai ancora proposto nulla.</strong>
            Qui trovi le tue proposte e il loro stato nel pool del gruppo.
          </p>
          <Link className="button button-outline" href="/play/crea">
            Proponi un gioco
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="play-section pool-section">
      <SectionHeading title="Le tue proposte" />
      <p className="muted section-description">
        Modificale o ritirale prima del primo sorteggio. Dopo essere state scelte restano bloccate.
      </p>
      {groups.map((group) => (
        <div className="pool-group" key={group.key}>
          <div className="pool-group-head">
            <h3>{group.title}</h3>
            <span className="pool-count">{group.items.length}</span>
            <small>{group.hint}</small>
          </div>
          <ul className="pool-entry-list">
            {group.items.map((entry) => (
              <EditableEntry key={`${entry.source}-${entry.id}`} entry={entry} />
            ))}
          </ul>
        </div>
      ))}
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
        <div className="review-buttons">
          <small>Ritirata</small>
          <ConfirmAction
            action={erasePoolEntry}
            initial={INITIAL}
            label="Elimina definitivamente"
            confirmLabel="Elimina proposta"
            description="Eliminare definitivamente questa proposta ritirata? L'attività o la settimana di squadra già giocata resta nello storico."
            fields={{ entry_id: entry.id, source: entry.source }}
          />
        </div>
      )}
    </li>
  );
}

export function AdminPoolPanel({ entries }: { entries: PoolEntryView[] }) {
  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="POOL" title="Proposte nel pool" />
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
