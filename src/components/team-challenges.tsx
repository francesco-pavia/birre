"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";

import { FormatMotif } from "@/components/format-motif";
import { TeamProgress } from "@/components/team-progress";
import type { DailyActionState } from "@/lib/daily/actions";
import { resizeForUpload } from "@/lib/daily/resize";
import { useActionSound } from "@/lib/ui/use-action-sound";
import { TEAM_LABELS, formatBirre, formatWeekRange } from "@/lib/scoring/format";
import {
  proposeTeamChallenge,
  submitTeamContribution,
  submitTeamResult,
} from "@/lib/team/actions";
import type {
  TeamChallengeDetail,
  TeamChallengesView,
} from "@/lib/team/data";

const INITIAL: DailyActionState = { status: "idle" };

function ResultForm({
  view,
  detail,
}: {
  view: TeamChallengesView;
  detail: TeamChallengeDetail;
}) {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  useActionSound(state);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = new FormData(form);

    startTransition(async () => {
      const file = raw.get("proof");
      if (!(file instanceof File) || file.size === 0) {
        setState({ status: "error", message: "La foto è obbligatoria." });
        return;
      }

      const prepared = new FormData();
      prepared.set("week_id", view.weekId);
      prepared.set("kind", detail.kind);
      prepared.set("value", String(raw.get("value") ?? ""));
      prepared.set("note", String(raw.get("note") ?? ""));
      prepared.set("proof", await resizeForUpload(file), "proof.jpg");

      const result = await submitTeamResult(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="form-stack team-result-form">
      {detail.evidence === "numeric_result" ? (
        <label className="field">
          <span>
            Risultato della squadra{detail.unit ? ` (${detail.unit})` : ""}
          </span>
          <input name="value" type="number" step="any" min="0" required />
        </label>
      ) : null}
      <label className="field">
        <span>Nota (facoltativa)</span>
        <textarea
          name="note"
          maxLength={500}
          placeholder="Aggiungi una nota sulla sfida della squadra."
        />
      </label>
      <label className="field">
        <span>Foto della prova (obbligatoria)</span>
        <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required />
      </label>
      <button className="button button-outline" type="submit" disabled={pending}>
        {pending ? "Invio…" : "Invia il risultato"}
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

function ContributionForm({
  view,
  spec,
}: {
  view: TeamChallengesView;
  spec: TeamChallengeDetail;
}) {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  useActionSound(state);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    startTransition(async () => {
      const file = data.get("proof");
      if (!(file instanceof File) || file.size === 0) {
        setState({ status: "error", message: "La foto è obbligatoria." });
        return;
      }

      const prepared = new FormData();
      prepared.set("week_id", view.weekId);
      prepared.set("value", String(data.get("value") ?? ""));
      prepared.set("note", String(data.get("note") ?? ""));
      prepared.set("proof", await resizeForUpload(file), "proof.jpg");

      const result = await submitTeamContribution(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="form-stack team-result-form">
      <label className="field">
        <span>
          Contributo {spec.unit ? `(${spec.unit})` : ""}
        </span>
        <input name="value" type="number" step="any" min="0.01" required />
      </label>
      <label className="field">
        <span>Nota (facoltativa)</span>
        <input name="note" maxLength={500} placeholder="Es. passeggiata di stasera" />
      </label>
      <label className="field">
        <span>Foto del contributo (obbligatoria)</span>
        <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required />
      </label>
      <button className="button button-outline" type="submit" disabled={pending}>
        {pending ? "Invio…" : "Aggiungi al progresso"}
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

function ChallengeCard({ view, detail }: { view: TeamChallengesView; detail: TeamChallengeDetail }) {
  const headToHead = detail.kind === "head_to_head";
  const submission = detail.mySubmission;
  const closed = view.status === "finalized";

  const rule = headToHead
    ? "Sfida di tutta la settimana: ogni membro può aggiungere più contributi quando ne ha, con una foto a prova di ciascun contributo. La squadra con il totale più alto prende 200 🍺 a fine settimana; in pareggio ne prendono 200 entrambe. Chi non registra contributi non prende birre. Ogni contributo è controllato da un Salsicciaro Maggiore."
    : "Ogni squadra viene valutata da sola: quando completa la sfida ottiene subito 200 🍺.";

  return (
    <article className={`challenge-card ${headToHead ? "head-to-head" : "within-team"}`}>
      <span className="challenge-kind">
        {headToHead ? "TESTA A TESTA · 200 BIRRE" : "ALL'INTERNO DELLA SQUADRA · 200 BIRRE"}
      </span>
      <FormatMotif
        kind={headToHead ? "head_to_head" : "within_team"}
        variant="game"
        className="challenge-symbol"
      />
      <h3>{detail.objective}</h3>
      <p>{rule}</p>
      {detail.form === "numeric" && detail.unit ? (
        <p className="muted">
          Unità: {detail.unit}
          {detail.target !== null ? ` · obiettivo almeno ${detail.target}` : ""}
        </p>
      ) : null}
      {!headToHead && detail.requireAllMembers ? (
        <p className="muted">Per questa sfida deve contribuire ogni membro della squadra.</p>
      ) : null}

      {headToHead ? (
        <TeamProgress
          birre={detail.progress?.birre ?? 0}
          salsicce={detail.progress?.salsicce ?? 0}
          unit={detail.unit}
          myTeam={view.myTeam}
        />
      ) : (
        <div className="challenge-metric">
          <span className="challenge-team">
            <span className="team-name birre-text">
              <i className="team-dot birre-dot" />
              {TEAM_LABELS.birre}
              {view.myTeam === "birre" ? <b className="you-tag">TU</b> : null}
            </span>
            <strong className="challenge-value">{formatBirre(view.scores.birre)}</strong>
          </span>
          <i>VS</i>
          <span className="challenge-team challenge-team-right">
            <span className="team-name salsicce-text">
              <i className="team-dot salsicce-dot" />
              {TEAM_LABELS.salsicce}
              {view.myTeam === "salsicce" ? <b className="you-tag">TU</b> : null}
            </span>
            <strong className="challenge-value">{formatBirre(view.scores.salsicce)}</strong>
          </span>
        </div>
      )}

      {!headToHead ? (
        <p className="muted">
          Prova: {detail.evidence === "numeric_result" ? "risultato numerico e foto" : "foto"}
          {" · "}controllata da un Salsicciaro Maggiore.
        </p>
      ) : null}

      {headToHead ? (
        <div className="contribution-list">
          {detail.myContributions.length === 0 ? (
            <p className="muted">Non hai ancora aggiunto contributi questa settimana.</p>
          ) : (
            detail.myContributions.map((entry) => (
              <div className="contribution-row" key={entry.id}>
                <span>
                  <strong>{entry.value}{detail.unit ? ` ${detail.unit}` : ""}</strong>
                  {entry.note ? ` · ${entry.note}` : ""}
                </span>
                {entry.proofUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="contribution-proof-thumb"
                    src={entry.proofUrl}
                    alt="Foto del contributo"
                  />
                ) : null}
                <span className={`contribution-status status-${entry.status}`}>
                  {entry.status === "pending"
                    ? "in revisione"
                    : entry.status === "approved"
                      ? "approvato"
                      : `rifiutato${entry.reviewNote ? `: ${entry.reviewNote}` : ""}`}
                </span>
              </div>
            ))
          )}
          {!closed ? <ContributionForm view={view} spec={detail} /> : null}
        </div>
      ) : (
        <>
          {submission?.status === "approved" ? (
            <span className="live-pill">
              <i className="live-dot" /> RISULTATO APPROVATO
            </span>
          ) : null}
          {submission?.status === "pending" ? (
            <span className="live-pill">
              <i className="live-dot" /> IN REVISIONE
            </span>
          ) : null}
          {submission?.status === "rejected" ? (
            <p className="auth-alert" role="alert">
              Risultato rifiutato
              {submission.reviewNote ? `: ${submission.reviewNote}` : "."}{" "}
              {closed ? "Settimana chiusa." : "La squadra può riprovare."}
            </p>
          ) : null}
          {submission?.proofUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="challenge-proof-thumb"
              src={submission.proofUrl}
              alt="Prova fotografica della squadra"
            />
          ) : null}
          {!closed && (!submission || submission.status === "rejected") ? (
            <ResultForm view={view} detail={detail} />
          ) : null}
        </>
      )}
    </article>
  );
}

export function TeamProposal() {
  const [state, action, pending] = useActionState(proposeTeamChallenge, INITIAL);
  useActionSound(state);
  const [kind, setKind] = useState<"head_to_head" | "within_team">("within_team");
  const [form, setForm] = useState<"task" | "numeric">("task");

  return (
    <section className="proposal-panel">
      <form action={action} className="form-stack">
        <label className="field">
          <span>Tipo di sfida</span>
          <select
            name="kind"
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as "head_to_head" | "within_team")
            }
          >
            <option value="within_team">All&apos;interno della squadra</option>
            <option value="head_to_head">Testa a testa</option>
          </select>
        </label>
        <label className="field">
          <span>Obiettivo</span>
          <input
            name="objective"
            required
            minLength={5}
            maxLength={140}
            placeholder="Es. Camminate insieme almeno 10 km"
          />
        </label>
        <label className="field">
          <span>Tipo di obiettivo</span>
          <select
            name="form"
            value={form}
            onChange={(event) => setForm(event.target.value as "task" | "numeric")}
          >
            <option value="task">Compito da completare</option>
            <option value="numeric">Risultato numerico</option>
          </select>
        </label>
        <label className="field">
          <span>Come si dimostra</span>
          <select name="evidence" defaultValue={form === "numeric" ? "numeric_result" : "proof"}>
            {form === "numeric" ? (
              <option value="numeric_result">Risultato numerico</option>
            ) : (
              <option value="proof">Descrizione o foto</option>
            )}
          </select>
        </label>
        {form === "numeric" ? (
          <div className="event-form-grid">
            <label className="field">
              <span>Unità di misura</span>
              <input name="unit" maxLength={20} placeholder="km, passi…" />
            </label>
            {kind === "within_team" ? (
              <label className="field">
                <span>Obiettivo numerico</span>
                <input name="target" type="number" step="any" min="0.01" />
              </label>
            ) : null}
          </div>
        ) : null}
        {kind === "within_team" ? (
          <label className="checkbox-field">
            <input type="checkbox" name="require_all" />
            <span>Deve contribuire ogni membro della squadra</span>
          </label>
        ) : null}
        <p className="daily-footnote">
          Le sfide entrano nel pool senza approvazione preliminare. Ogni risultato
          è controllato da un Salsicciaro Maggiore prima di assegnare le birre.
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
    </section>
  );
}

export function TeamChallenges({ view }: { view: TeamChallengesView | null }) {
  if (!view) {
    return (
      <section className="play-section">
        <div className="empty-pool">
          <span>✦</span>
          <p>La settimana di squadra non è ancora pronta. Ricarica la pagina.</p>
        </div>
      </section>
    );
  }

  const hasChallenges = view.headToHead || view.withinTeam;

  return (
    <section className="play-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            SETTIMANA · {formatWeekRange(view.startsAt, view.endsAt).toUpperCase()}
          </span>
          <h2>Sfide di squadra</h2>
        </div>
      </div>
      <p className="muted section-description">
        200 🍺 per ogni sfida vinta o completata. A fine settimana le birre della
        squadra vanno a tutti i suoi membri. La revisione va fatta entro la chiusura.
      </p>
      {hasChallenges ? (
        <div className="challenge-grid">
          {view.headToHead ? (
            <ChallengeCard view={view} detail={view.headToHead} />
          ) : null}
          {view.withinTeam ? (
            <ChallengeCard view={view} detail={view.withinTeam} />
          ) : null}
        </div>
      ) : (
        <div className="empty-pool">
          <span>✦</span>
          <p>
            Il pool di squadra è vuoto per uno dei due formati. Le squadre non si
            allenano nel vuoto: proponi una sfida.
          </p>
        </div>
      )}
    </section>
  );
}
