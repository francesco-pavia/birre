"use client";

import { useActionState } from "react";

import { SectionHeading } from "@/components/ui";
import type { DailyActionState } from "@/lib/daily/actions";
import { TEAM_LABELS } from "@/lib/scoring/format";
import { reviewTeamChallenge, reviewTeamContribution } from "@/lib/team/actions";
import type {
  PendingTeamContributionReview,
  PendingTeamReview,
} from "@/lib/team/review";

const INITIAL: DailyActionState = { status: "idle" };

function ReviewItem({ review }: { review: PendingTeamReview }) {
  const [state, action, pending] = useActionState(reviewTeamChallenge, INITIAL);

  return (
    <li className="review-item">
      <div className="review-copy">
        <strong>
          {review.displayName} · {TEAM_LABELS[review.team]}
        </strong>
        <small>
          {review.kind === "head_to_head" ? "Testa a testa" : "All'interno della squadra"} ·{" "}
          {review.objective}
        </small>
        {review.requireAllMembers ? (
          <span className="review-note">Richiede il contributo di tutti i membri.</span>
        ) : null}
        {review.resultValue !== null ? (
          <span className="review-value">
            Risultato: {review.resultValue}
            {review.unit ? ` ${review.unit}` : ""}
            {review.target !== null ? ` (obiettivo ${review.target})` : ""}
          </span>
        ) : null}
        {review.note ? <span className="review-note">{review.note}</span> : null}
        {review.proofUrl ? (
          // Private, short-lived signed URL: keep it out of the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="challenge-proof-thumb"
            src={review.proofUrl}
            alt={`Prova della squadra ${TEAM_LABELS[review.team]}`}
          />
        ) : null}
        <small>
          Entro il{" "}
          {new Intl.DateTimeFormat("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(review.weekEndsAt))}
        </small>
      </div>

      <form action={action} className="review-controls">
        <input type="hidden" name="week_id" value={review.weekId} />
        <input type="hidden" name="kind" value={review.kind} />
        <input type="hidden" name="team" value={review.team} />
        <input
          name="note"
          maxLength={500}
          placeholder="Nota per la squadra (facoltativa)"
          aria-label={`Nota per ${TEAM_LABELS[review.team]}`}
        />
        <div className="review-buttons">
          <button
            className="button button-dark"
            type="submit"
            name="decision"
            value="approve"
            disabled={pending}
          >
            Approva
          </button>
          <button
            className="button button-outline"
            type="submit"
            name="decision"
            value="reject"
            disabled={pending}
          >
            Rifiuta
          </button>
        </div>
        {state.status === "error" ? (
          <p className="auth-alert" role="alert">
            {state.message}
          </p>
        ) : null}
      </form>
    </li>
  );
}

function ContributionItem({ review }: { review: PendingTeamContributionReview }) {
  const [state, action, pending] = useActionState(reviewTeamContribution, INITIAL);

  return (
    <li className="review-item">
      <div className="review-copy">
        <strong>
          {review.displayName} · {TEAM_LABELS[review.team]}
        </strong>
        <span className="review-value">Contributo: {review.value}</span>
        {review.note ? <span className="review-note">{review.note}</span> : null}
        {review.proofUrl ? (
          // Private, short-lived signed URL: keep it out of the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="challenge-proof-thumb"
            src={review.proofUrl}
            alt={`Prova del contributo di ${review.displayName}`}
          />
        ) : null}
        <small>
          Entro il{" "}
          {new Intl.DateTimeFormat("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(review.weekEndsAt))}
        </small>
      </div>

      <form action={action} className="review-controls">
        <input type="hidden" name="contribution_id" value={review.id} />
        <input
          name="note"
          maxLength={500}
          placeholder="Nota (facoltativa)"
          aria-label={`Nota per il contributo di ${review.displayName}`}
        />
        <div className="review-buttons">
          <button className="button button-dark" type="submit" name="decision" value="approve" disabled={pending}>
            Approva
          </button>
          <button className="button button-outline" type="submit" name="decision" value="reject" disabled={pending}>
            Rifiuta
          </button>
        </div>
        {state.status === "error" ? (
          <p className="auth-alert" role="alert">{state.message}</p>
        ) : null}
      </form>
    </li>
  );
}

export function TeamContributionReviewQueue({
  reviews,
}: {
  reviews: PendingTeamContributionReview[];
}) {
  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="SQUADRE" title="Contributi testa a testa da revisionare" />
      <p className="panel-subtitle">
        {reviews.length === 0
          ? "Nessun contributo in attesa."
          : `${reviews.length} in attesa. I contributi approvati si sommano al totale della squadra e vanno revisionati entro la chiusura della settimana.`}
      </p>
      {reviews.length > 0 ? (
        <ul className="review-list">
          {reviews.map((review) => (
            <ContributionItem key={review.id} review={review} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function TeamReviewQueue({ reviews }: { reviews: PendingTeamReview[] }) {
  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="SQUADRE" title="Risultati di squadra da revisionare" />
      <p className="panel-subtitle">
        {reviews.length === 0
          ? "Nessun risultato in attesa."
          : `${reviews.length} in attesa. Le revisioni vanno chiuse prima della fine della settimana.`}
      </p>
      {reviews.length > 0 ? (
        <ul className="review-list">
          {reviews.map((review) => (
            <ReviewItem
              key={`${review.weekId}-${review.kind}-${review.team}`}
              review={review}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
