"use client";

import { useActionState } from "react";

import {
  proposePoll,
  voteDailyPoll,
  type DailyActionState,
} from "@/lib/daily/actions";
import { FormatMotif } from "@/components/format-motif";
import type { DailyActivityView } from "@/lib/daily/data";
import { formatBirre } from "@/lib/scoring/format";
import { useBirreReward } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

function votesLabel(votes: number): string {
  return votes === 1 ? "1 voto" : `${votes} voti`;
}

export function DailyPoll({ activity }: { activity: DailyActivityView }) {
  const [voteState, voteAction, voting] = useActionState(voteDailyPoll, INITIAL);
  useActionSound(voteState);
  useBirreReward(activity.myPoints >= 25 ? 25 : 0, "daily_poll_vote");
  useBirreReward(activity.myPoints >= 50 ? 25 : 0, "daily_poll_bonus");
  const closed = activity.status === "closed";
  const winner = activity.options.find((option) => option.index === activity.winner);
  const chosen = activity.options.find((option) => option.index === activity.myOption);

  if (activity.kind !== "poll") {
    return (
      <div className="custom-daily">
        <FormatMotif kind="ballot" variant="game" />
        <div>
          <span className="eyebrow">ATTIVITÀ DEL GIORNO</span>
          <h2>{activity.title}</h2>
          <p>Questo formato arriva con la prossima parte di Gioca.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="poll-card">
      <div>
        <div className="motif-heading">
          <FormatMotif kind="ballot" variant="game" />
          <span className="eyebrow">SONDAGGIO · 25 BIRRE + BONUS</span>
        </div>
        <h2>{activity.title}</h2>
        <p>
          25 🍺 per votare, altre 25 🍺 se scegli l’opzione più votata.{" "}
          {closed ? "Il sondaggio è chiuso." : "Puoi cambiare voto fino alla chiusura."}
        </p>
        {closed && winner ? (
          <p className="daily-footnote">
            Ha vinto: <strong>{winner.label}</strong>
          </p>
        ) : null}
        {!closed && chosen ? (
          <span className="live-pill">
            <i className="live-dot" /> VOTO REGISTRATO
          </span>
        ) : null}
      </div>

      <div className="poll-options" role="group" aria-label="Opzioni del sondaggio">
        {activity.options.map((option) => {
          const selected = activity.myOption === option.index;
          const share =
            activity.totalVotes > 0
              ? Math.round((option.votes / activity.totalVotes) * 100)
              : 0;

          return (
            <form key={option.index} action={voteAction}>
              <input type="hidden" name="activity_id" value={activity.id} />
              <input type="hidden" name="option" value={option.index} />
              <button
                className={`poll-option ${selected ? "selected" : ""}`}
                type="submit"
                aria-pressed={selected}
                disabled={closed || voting}
              >
                <span>{option.label}</span>
                <span className="poll-count">
                  {votesLabel(option.votes)} · {share}%
                </span>
              </button>
            </form>
          );
        })}
      </div>

      <span className="daily-footnote">
        {activity.totalVotes} di {activity.eligible} hanno votato
        {activity.myPoints > 0 ? ` · hai guadagnato ${formatBirre(activity.myPoints)}` : ""}
      </span>

      {voteState.status === "error" ? (
        <p className="auth-alert" role="alert">
          {voteState.message}
        </p>
      ) : null}
    </div>
  );
}

export function PollProposal() {
  const [state, action, pending] = useActionState(proposePoll, INITIAL);
  useActionSound(state);

  return (
    <details className="crea-proposal">
      <summary>
        <FormatMotif kind="ballot" variant="game" />
        <span className="crea-card-label">
          <strong>Sondaggio</strong>
          <small>Una domanda con opzioni: vince la più votata.</small>
        </span>
      </summary>
      <form action={action} className="form-stack">
        <label className="field">
          <span>Domanda</span>
          <input
            name="question"
            required
            minLength={5}
            maxLength={140}
            placeholder="Es. Dove andiamo a mangiare venerdì?"
          />
        </label>
        <label className="field">
          <span>Opzione 1</span>
          <input name="option_1" required maxLength={80} />
        </label>
        <label className="field">
          <span>Opzione 2</span>
          <input name="option_2" required maxLength={80} />
        </label>
        <label className="field">
          <span>Opzione 3 (facoltativa)</span>
          <input name="option_3" maxLength={80} />
        </label>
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
