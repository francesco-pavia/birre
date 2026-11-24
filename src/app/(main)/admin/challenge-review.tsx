"use client";

import { useActionState } from "react";

import { SectionHeading } from "@/components/ui";
import {
  reviewChallengeCompletion,
  type DailyActionState,
} from "@/lib/daily/actions";
import type { PendingChallengeReview } from "@/lib/daily/review";
import { formatBirre } from "@/lib/scoring/format";

const INITIAL: DailyActionState = { status: "idle" };

function ReviewItem({ review }: { review: PendingChallengeReview }) {
  const [state, action, pending] = useActionState(reviewChallengeCompletion, INITIAL);

  return (
    <li className="review-item">
      <div className="review-copy">
        <strong>{review.displayName}</strong>
        <small>
          {review.objective} · {formatBirre(review.reward)}
        </small>
        {review.submittedValue !== null ? (
          <span className="review-value">
            Risultato: {review.submittedValue}
            {review.unit ? ` ${review.unit}` : ""}
            {review.form === "numeric" && review.target !== null
              ? ` (obiettivo ${review.target})`
              : ""}
          </span>
        ) : null}
        {review.submissionNote ? (
          <span className="review-note">{review.submissionNote}</span>
        ) : null}
        {review.proofUrl ? (
          // Private, short-lived signed URL: keep it out of the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="challenge-proof-thumb"
            src={review.proofUrl}
            alt={`Prova inviata da ${review.displayName}`}
            width={1200}
            height={900}
          />
        ) : null}
      </div>

      <form action={action} className="review-controls">
        <input type="hidden" name="activity_id" value={review.activityId} />
        <input type="hidden" name="user_id" value={review.userId} />
        <input
          name="note"
          maxLength={500}
          placeholder="Nota per il membro (facoltativa)"
          aria-label={`Nota per ${review.displayName}`}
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

export function ChallengeReviewQueue({
  reviews,
}: {
  reviews: PendingChallengeReview[];
}) {
  return (
    <section className="panel admin-panel">
      <SectionHeading eyebrow="SFIDE" title="Completamenti da revisionare" />
      <p className="panel-subtitle">
        {reviews.length === 0
          ? "Nessun completamento in attesa."
          : `${reviews.length} in attesa. Approvare assegna le Birre della sfida.`}
      </p>
      {reviews.length > 0 ? (
        <ul className="review-list">
          {reviews.map((review) => (
            <ReviewItem
              key={`${review.activityId}-${review.userId}`}
              review={review}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
