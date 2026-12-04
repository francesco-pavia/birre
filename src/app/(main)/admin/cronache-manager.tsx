"use client";

import { useActionState } from "react";

import {
  discardCronache,
  generateCronacheDraft,
  publishCronache,
  removeDemoCronache,
  saveCronacheContent,
} from "@/lib/cronache/actions";
import { formatCronacheWeek } from "@/lib/cronache/format";
import type { CronacheActionState, CronacheEntry } from "@/lib/cronache/types";

const INITIAL: CronacheActionState = { status: "idle", message: "" };

function Feedback({ state }: { state: CronacheActionState }) {
  if (state.status === "idle" || !state.message) return null;
  return (
    <p className={state.status === "error" ? "auth-alert" : "auth-note"} role={state.status === "error" ? "alert" : "status"}>
      {state.message}
    </p>
  );
}

function GenerateForm({ aiConfigured }: { aiConfigured: boolean }) {
  const [state, action, pending] = useActionState(generateCronacheDraft, INITIAL);

  return (
    <form action={action}>
      <button className="button button-dark" type="submit" disabled={pending}>
        {pending ? "Generazione…" : "Genera bozza ora"}
      </button>
      <Feedback state={state} />
      <p className="admin-inline-note">
        {aiConfigured
          ? "Il testo viene creato dal generatore AI configurato."
          : "Generatore AI non configurato: viene creata una bozza dimostrativa locale."}
      </p>
    </form>
  );
}

function DraftControls({ entry }: { entry: CronacheEntry }) {
  const [publishState, publishAction, publishing] = useActionState(publishCronache, INITIAL);
  const [discardState, discardAction, discarding] = useActionState(discardCronache, INITIAL);
  const [saveState, saveAction, saving] = useActionState(saveCronacheContent, INITIAL);

  function publish() {
    const data = new FormData();
    data.set("week_start", entry.weekStart);
    void publishAction(data);
  }

  function discard() {
    if (!window.confirm(`Eliminare la bozza della settimana ${formatCronacheWeek(entry.weekStart)}?`)) {
      return;
    }
    const data = new FormData();
    data.set("week_start", entry.weekStart);
    void discardAction(data);
  }

  return (
    <li className="cronache-admin-row">
      <div>
        <strong>{formatCronacheWeek(entry.weekStart)}</strong>
        <small>
          {entry.generator === "stub" ? "Dimostrativa" : "AI"} ·{" "}
          {new Intl.DateTimeFormat("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Zurich",
          }).format(new Date(entry.generatedAt))}
        </small>
        <form action={saveAction} className="cronache-edit-form">
          <input type="hidden" name="week_start" value={entry.weekStart} />
          <label className="field">
            <span>Testo della cronaca</span>
            <textarea name="content" defaultValue={entry.content} rows={10} />
          </label>
          <button className="button button-outline" type="submit" disabled={saving}>
            {saving ? "Salvataggio…" : "Salva modifiche"}
          </button>
          <Feedback state={saveState} />
        </form>
      </div>
      <div className="cronache-admin-actions">
        <button className="button button-dark" type="button" onClick={publish} disabled={publishing}>
          {publishing ? "Pubblicazione…" : "Pubblica"}
        </button>
        <button
          className="button button-outline"
          type="button"
          onClick={discard}
          disabled={discarding}
        >
          Elimina
        </button>
        <Feedback state={publishState} />
        <Feedback state={discardState} />
      </div>
    </li>
  );
}

function DemoCleanup() {
  const [state, action, pending] = useActionState(removeDemoCronache, INITIAL);

  function remove() {
    if (!window.confirm("Rimuovere tutte le cronache dimostrative pubblicate finora?")) return;
    void action();
  }

  return (
    <div>
      <button className="button button-outline" type="button" onClick={remove} disabled={pending}>
        {pending ? "Rimozione…" : "Rimuovi cronache dimostrative"}
      </button>
      <Feedback state={state} />
      <p className="admin-inline-note">
        Usa questa azione quando configuri un generatore AI: elimina solo le cronache con etichetta
        dimostrativa.
      </p>
    </div>
  );
}

export function CronacheManager({
  entries,
  aiConfigured,
}: {
  entries: CronacheEntry[];
  aiConfigured: boolean;
}) {
  const drafts = entries.filter((entry) => entry.status === "draft");

  return (
    <section className="panel admin-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">CRONACHE</span>
          <h2>Cronache di Birre</h2>
        </div>
      </div>
      <p className="panel-subtitle">
        La cronaca settimanale viene creata il lunedì. Pubblica una bozza per renderla visibile a
        tutto il gruppo.
      </p>

      <GenerateForm aiConfigured={aiConfigured} />

      <h3 className="cronache-admin-subhead">Bozze in attesa ({drafts.length})</h3>
      {drafts.length === 0 ? (
        <p className="muted">Nessuna bozza in attesa.</p>
      ) : (
        <ul className="cronache-admin-list">
          {drafts.map((entry) => (
            <DraftControls entry={entry} key={entry.weekStart} />
          ))}
        </ul>
      )}

      <DemoCleanup />
    </section>
  );
}
