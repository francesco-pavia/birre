"use client";

import {
  useActionState,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import {
  guessDailyPhoto,
  proposePhoto,
  type DailyActionState,
} from "@/lib/daily/actions";
import type { DailyActivityView } from "@/lib/daily/data";
import { MONTH_NAMES, formatPhotoDate, photoYears } from "@/lib/daily/format";

const INITIAL: DailyActionState = { status: "idle" };
const MAX_EDGE = 1600;

/**
 * Resize in the browser before uploading. This keeps the request far below the
 * platform body limit and turns an iPhone HEIC into a JPEG the server accepts.
 * It is a convenience only: the server re-encodes again and strips metadata.
 */
async function resizeForUpload(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) return file;

      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      return blob ?? file;
    } finally {
      bitmap.close();
    }
  } catch {
    // A format this browser cannot decode still goes to the server, which
    // answers with a clear message if it cannot read it either.
    return file;
  }
}

function MonthSelect({ name, defaultValue }: { name: string; defaultValue?: number }) {
  return (
    <label className="field">
      <span>Mese</span>
      <select name={name} required defaultValue={defaultValue ?? ""}>
        <option value="" disabled>
          Scegli
        </option>
        {MONTH_NAMES.map((month, index) => (
          <option key={month} value={index + 1}>
            {month}
          </option>
        ))}
      </select>
    </label>
  );
}

function YearSelect({ name, defaultValue }: { name: string; defaultValue?: number }) {
  return (
    <label className="field">
      <span>Anno</span>
      <select name={name} required defaultValue={defaultValue ?? ""}>
        <option value="" disabled>
          Scegli
        </option>
        {photoYears().map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DailyPhoto({ activity }: { activity: DailyActivityView }) {
  const [state, action, pending] = useActionState(guessDailyPhoto, INITIAL);
  const closed = activity.status === "closed";
  const guessed = activity.myGuessMonth !== null && activity.myGuessYear !== null;
  const answer =
    activity.answerMonth !== null && activity.answerYear !== null
      ? formatPhotoDate(activity.answerMonth, activity.answerYear)
      : null;
  const myGuess =
    activity.myGuessMonth !== null && activity.myGuessYear !== null
      ? formatPhotoDate(activity.myGuessMonth, activity.myGuessYear)
      : null;
  const correct =
    closed &&
    guessed &&
    activity.myGuessMonth === activity.answerMonth &&
    activity.myGuessYear === activity.answerYear;

  return (
    <div className="photo-card">
      <div className="photo-figure">
        {activity.photoUrl ? (
          // A private, short-lived signed URL: the Next image optimizer would
          // cache and re-serve it beyond its expiry.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="daily-photo-image"
            src={activity.photoUrl}
            alt="Foto del gruppo da datare"
          />
        ) : (
          <div className="photo-missing" role="img" aria-label="Foto non più disponibile">
            ✦
          </div>
        )}
      </div>

      <div className="photo-copy">
        <span className="eyebrow">FOTO DEL GIORNO · 50 BIRRE</span>
        <h2>{activity.title}</h2>
        <p>
          Indovina mese e anno: 50 Birre se ci prendi, zero se sbagli.{" "}
          {closed
            ? "L’attività è chiusa."
            : "Hai una sola ipotesi, quindi scegli bene."}
        </p>

        {closed ? (
          <div className="photo-result">
            {answer ? (
              <p className="daily-footnote">
                La foto è di <strong>{answer}</strong>
                {activity.correctCount !== null
                  ? ` · ${activity.correctCount} ${activity.correctCount === 1 ? "membro ha" : "membri hanno"} indovinato`
                  : ""}
              </p>
            ) : null}
            {myGuess ? (
              <p className="daily-footnote">
                La tua ipotesi: {myGuess} ·{" "}
                {correct ? "hai guadagnato 50 Birre" : "nessuna Birre questa volta"}
              </p>
            ) : (
              <p className="daily-footnote">Non hai risposto in tempo.</p>
            )}
          </div>
        ) : guessed ? (
          <span className="live-pill">
            <i className="live-dot" /> IPOTESI REGISTRATA
          </span>
        ) : (
          <form action={action} className="photo-guess-form">
            <input type="hidden" name="activity_id" value={activity.id} />
            <MonthSelect name="month" />
            <YearSelect name="year" />
            <button className="button button-dark" type="submit" disabled={pending}>
              {pending ? "Invio…" : "Invia l’ipotesi"}
            </button>
          </form>
        )}

        {!closed && myGuess ? (
          <p className="daily-footnote">
            La tua ipotesi: {myGuess}. Il risultato arriva alla chiusura.
          </p>
        ) : null}

        <span className="daily-footnote">
          {activity.totalVotes} di {activity.eligible} hanno risposto
          {activity.myPoints > 0 ? ` · hai guadagnato ${activity.myPoints} Birre` : ""}
        </span>

        {state.status === "error" ? (
          <p className="auth-alert" role="alert">
            {state.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function PhotoProposal() {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = new FormData(form);

    startTransition(async () => {
      const file = raw.get("photo");
      const prepared = new FormData();
      prepared.set("month", String(raw.get("month") ?? ""));
      prepared.set("year", String(raw.get("year") ?? ""));

      if (file instanceof File && file.size > 0) {
        prepared.set("photo", await resizeForUpload(file), "photo.jpg");
      }

      const result = await proposePhoto(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    });
  }

  return (
    <details className="poll-proposal">
      <summary>Proponi una foto</summary>
      <form onSubmit={handleSubmit} className="form-stack">
        <label className="field">
          <span>Foto del gruppo</span>
          <input
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
          />
        </label>
        <p className="daily-footnote">
          Scegli una foto dall’album condiviso. Togliamo i dati di posizione e la
          immagine viene eliminata 30 giorni dopo la chiusura.
        </p>
        <MonthSelect name="month" />
        <YearSelect name="year" />
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending ? "Caricamento…" : "Aggiungi al pool"}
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
