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
import { FormatMotif } from "@/components/format-motif";
import type { DailyActivityView } from "@/lib/daily/data";
import {
  MONTH_NAMES,
  daysInMonth,
  formatPhotoDate,
  photoYears,
} from "@/lib/daily/format";
import { resizeForUpload } from "@/lib/daily/resize";
import { formatBirre } from "@/lib/scoring/format";
import { useBirreReward } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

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
  useActionSound(state);
  useBirreReward(activity.myPoints, "daily_photo_correct");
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
        <div className="motif-heading">
          <FormatMotif kind="frame" variant="game" />
          <span className="eyebrow">FOTO DEL GIORNO · 50 BIRRE</span>
        </div>
        <h2>{activity.title}</h2>
        <p>
          Indovina mese e anno: 50 🍺 se ci prendi, zero se sbagli.{" "}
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
                {correct ? "hai guadagnato 50 🍺" : "nessuna Birre questa volta"}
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
          {activity.myPoints > 0 ? ` · hai guadagnato ${formatBirre(activity.myPoints)}` : ""}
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

type ProposalDateFieldsProps = {
  month: number;
  year: number;
  day: string;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
  onDayChange: (day: string) => void;
};

function ProposalDateFields({
  month,
  year,
  day,
  onMonthChange,
  onYearChange,
  onDayChange,
}: ProposalDateFieldsProps) {
  const maxDay = daysInMonth(month, year);

  return (
    <>
      <label className="field">
        <span>Mese</span>
        <select
          name="month"
          required
          value={month}
          onChange={(event) => onMonthChange(Number(event.target.value))}
        >
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={index + 1}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Anno</span>
        <select
          name="year"
          required
          value={year}
          onChange={(event) => onYearChange(Number(event.target.value))}
        >
          {photoYears().map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Giorno (facoltativo)</span>
        <select
          name="day"
          value={day}
          onChange={(event) => onDayChange(event.target.value)}
        >
          <option value="">Non ricordo</option>
          {Array.from({ length: maxDay }, (_, index) => index + 1).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function PhotoProposal() {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [day, setDay] = useState("");
  useActionSound(state);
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
      prepared.set("day", String(raw.get("day") ?? ""));
      prepared.set("title", String(raw.get("title") ?? ""));

      if (file instanceof File && file.size > 0) {
        prepared.set("photo", await resizeForUpload(file), "photo.jpg");
      }

      const result = await proposePhoto(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") {
        form.reset();
        setMonth(new Date().getMonth() + 1);
        setYear(new Date().getFullYear());
        setDay("");
      }
    });
  }

  return (
    <details className="crea-proposal">
      <summary>
        <FormatMotif kind="frame" variant="game" />
        <span className="crea-card-label">
          <strong>Foto del giorno</strong>
          <small>Una foto del gruppo con mese e anno da indovinare; giorno e titolo sono facoltativi.</small>
        </span>
      </summary>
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
          Scegli una foto dall’album condiviso. Togliamo i dati di posizione; dopo
          la chiusura la foto resta nella Bacheca delle Memorie.
        </p>
        <ProposalDateFields
          month={month}
          year={year}
          day={day}
          onMonthChange={(value) => {
            setMonth(value);
            setDay("");
          }}
          onYearChange={(value) => {
            setYear(value);
            setDay("");
          }}
          onDayChange={setDay}
        />
        <label className="field">
          <span>Titolo (facoltativo)</span>
          <input
            name="title"
            type="text"
            minLength={5}
            maxLength={140}
            placeholder="Es. Gita al lago"
          />
          <small className="field-hint">
            Diventerà il titolo nella Bacheca delle Memorie. Se lo lasci vuoto:
            “Quando è stata scattata questa foto?”.
          </small>
        </label>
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
