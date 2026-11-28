"use client";

import {
  useActionState,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import {
  proposeCustomChallenge,
  submitChallengeCompletion,
  type DailyActionState,
} from "@/lib/daily/actions";
import { FormatMotif } from "@/components/format-motif";
import type { DailyActivityView, DailyChallengeSpec } from "@/lib/daily/data";
import { resizeForUpload } from "@/lib/daily/resize";
import { formatBirre } from "@/lib/scoring/format";
import { useBirreReward } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

function evidenceHint(spec: DailyChallengeSpec): string {
  return spec.evidence === "numeric_result"
    ? "Invia il tuo risultato: un Salsicciaro Maggiore lo controlla e poi assegna le Birre."
    : "Invia una descrizione o una foto come prova: un Salsicciaro Maggiore la controlla e poi assegna le Birre.";
}

function CompletionForm({
  activity,
  spec,
}: {
  activity: DailyActivityView;
  spec: DailyChallengeSpec;
}) {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  useActionSound(state);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = new FormData(form);

    startTransition(async () => {
      const prepared = new FormData();
      prepared.set("activity_id", activity.id);
      prepared.set("value", String(raw.get("value") ?? ""));
      prepared.set("note", String(raw.get("note") ?? ""));

      const file = raw.get("proof");
      if (file instanceof File && file.size > 0) {
        prepared.set("proof", await resizeForUpload(file), "proof.jpg");
      }

      const result = await submitChallengeCompletion(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="form-stack challenge-completion">
      {spec.evidence === "numeric_result" ? (
        <label className="field">
          <span>
            Il tuo risultato{spec.unit ? ` (${spec.unit})` : ""}
          </span>
          <input name="value" type="number" step="any" min="0" required />
        </label>
      ) : null}
      <label className="field">
        <span>
          {spec.evidence === "proof" ? "Descrizione della prova" : "Nota (facoltativa)"}
        </span>
        <textarea
          name="note"
          maxLength={500}
          placeholder={
            spec.evidence === "proof"
              ? "Racconta come hai completato la sfida."
              : "Aggiungi un dettaglio utile alla revisione."
          }
        />
      </label>
      <label className="field">
        <span>Foto (facoltativa)</span>
        <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      <button className="button button-dark" type="submit" disabled={pending}>
        {pending ? "Invio…" : "Invia il completamento"}
      </button>
      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === "saved" ? (
        <p className="auth-note" role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function DailyChallenge({ activity }: { activity: DailyActivityView }) {
  const spec = activity.challenge;
  const submission = activity.mySubmission;
  const closed = activity.status === "closed";
  useBirreReward(activity.myPoints, "daily_custom_reward");

  if (!spec) {
    return (
      <div className="custom-daily">
        <FormatMotif kind="target" variant="game" />
        <div>
          <span className="eyebrow">ATTIVITÀ DEL GIORNO</span>
          <h2>{activity.title}</h2>
          <p>Questo formato arriva con la prossima parte di Gioca.</p>
        </div>
      </div>
    );
  }

  const canSubmit = !closed && (!submission || submission.status === "rejected");
  const target =
    spec.form === "numeric" && spec.target !== null && spec.unit
      ? `Obiettivo: almeno ${spec.target} ${spec.unit}`
      : null;

  return (
    <div className="challenge-daily">
      <div className="motif-heading">
        <FormatMotif kind="target" variant="game" />
        <span className="eyebrow">SFIDA DEL GIORNO · {spec.reward} BIRRE</span>
      </div>
      <h2>{spec.objective}</h2>
      <p>{evidenceHint(spec)}</p>
      {target ? <p className="daily-footnote">{target}</p> : null}

      {submission?.status === "approved" ? (
        <div className="photo-result">
          <span className="live-pill">
            <i className="live-dot" /> APPROVATA
          </span>
          <p className="daily-footnote">
            Hai guadagnato {formatBirre(spec.reward)}
            {submission.reviewNote ? ` · ${submission.reviewNote}` : ""}
          </p>
        </div>
      ) : null}

      {submission?.status === "pending" ? (
        <div className="photo-result">
          <span className="live-pill">
            <i className="live-dot" /> IN REVISIONE
          </span>
          <p className="daily-footnote">
            {submission.value !== null
              ? `Risultato inviato: ${submission.value}${spec.unit ? ` ${spec.unit}` : ""}`
              : "Prova inviata"}
            {submission.note ? ` · ${submission.note}` : ""}
          </p>
          {submission.proofUrl ? (
            // Private, short-lived signed URL: keep it out of the image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="challenge-proof-thumb"
              src={submission.proofUrl}
              alt="La tua prova fotografica"
            />
          ) : null}
        </div>
      ) : null}

      {submission?.status === "rejected" ? (
        <p className="auth-alert" role="alert">
          Prova rifiutata
          {submission.reviewNote ? `: ${submission.reviewNote}` : "."}{" "}
          {closed ? "La sfida è chiusa." : "Puoi riprovare fino alla chiusura."}
        </p>
      ) : null}

      {!submission && closed ? (
        <p className="daily-footnote">Non hai partecipato a questa sfida.</p>
      ) : null}

      {canSubmit ? <CompletionForm activity={activity} spec={spec} /> : null}

      <span className="daily-footnote">
        {activity.completedCount ?? 0} di {activity.eligible} hanno completato
        {activity.myPoints > 0 ? ` · hai guadagnato ${formatBirre(activity.myPoints)}` : ""}
      </span>
    </div>
  );
}

export function ChallengeProposal() {
  const [state, action, pending] = useActionState(proposeCustomChallenge, INITIAL);
  useActionSound(state);
  const [form, setForm] = useState<"numeric" | "task">("task");

  return (
    <details className="crea-proposal">
      <summary>
        <FormatMotif kind="target" variant="game" />
        <span className="crea-card-label">
          <strong>Sfida del giorno</strong>
          <small>Un compito o un risultato, con premio in Birre.</small>
        </span>
      </summary>
      <form action={action} className="form-stack">
        <label className="field">
          <span>Obiettivo</span>
          <input
            name="objective"
            required
            minLength={5}
            maxLength={140}
            placeholder="Es. Fai una foto con tre membri della squadra"
          />
        </label>
        <label className="field">
          <span>Tipo di obiettivo</span>
          <select
            name="form"
            value={form}
            onChange={(event) => setForm(event.target.value as "numeric" | "task")}
          >
            <option value="task">Compito da completare</option>
            <option value="numeric">Risultato numerico</option>
          </select>
        </label>
        {form === "numeric" ? (
          <div className="event-form-grid">
            <label className="field">
              <span>Unità di misura</span>
              <input name="unit" maxLength={20} placeholder="km, passi, minuti…" />
            </label>
            <label className="field">
              <span>Obiettivo numerico</span>
              <input name="target" type="number" step="any" min="0.01" />
            </label>
          </div>
        ) : null}
        <label className="field">
          <span>Come si dimostra</span>
          <select name="evidence" defaultValue="proof">
            <option value="proof">Descrizione o foto</option>
            <option value="numeric_result">Risultato numerico</option>
          </select>
        </label>
        <label className="field">
          <span>Ricompensa</span>
          <select name="reward" defaultValue="50">
            <option value="25">25 🍺</option>
            <option value="50">50 🍺</option>
            <option value="100">100 🍺</option>
          </select>
        </label>
        <p className="daily-footnote">
          Chi propone la sfida può partecipare e guadagnare come tutti gli altri.
          Ogni completamento è controllato da un Salsicciaro Maggiore.
        </p>
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending ? "Invio…" : "Aggiungi al pool"}
        </button>
        {state.status === "error" ? (
          <p className="auth-alert" role="alert">
            {state.message}
          </p>
        ) : null}
        {state.status === "saved" ? (
          <p className="auth-note" role="status">
            {state.message}
          </p>
        ) : null}
      </form>
    </details>
  );
}
