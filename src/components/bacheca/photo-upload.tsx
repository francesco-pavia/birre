"use client";

import { useState, useTransition, type FormEvent } from "react";

import { FormatMotif } from "@/components/format-motif";
import {
  addMemoryBoardPhoto,
  type BachecaActionState,
} from "@/lib/bacheca/actions";
import { MONTH_NAMES, daysInMonth, photoYears } from "@/lib/daily/format";
import { resizeForUpload } from "@/lib/daily/resize";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: BachecaActionState = { status: "idle" };

export function PhotoUpload() {
  const [state, setState] = useState<BachecaActionState>(INITIAL);
  const [pending, startTransition] = useTransition();
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [day, setDay] = useState("");
  useActionSound(state);
  const maxDay = daysInMonth(month, year);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = new FormData(form);
    const prepared = new FormData();
    prepared.set("caption", String(raw.get("caption") ?? ""));
    prepared.set("month", String(raw.get("month") ?? ""));
    prepared.set("year", String(raw.get("year") ?? ""));
    prepared.set("day", String(raw.get("day") ?? ""));

    const file = raw.get("photo");
    if (!(file instanceof File) || file.size === 0) {
      setState({ status: "error", message: "Scegli una foto del gruppo." });
      return;
    }

    startTransition(async () => {
      prepared.set("photo", await resizeForUpload(file), "photo.jpg");
      const result = await addMemoryBoardPhoto(INITIAL, prepared);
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
    <details className="bacheca-add">
      <summary>
        <FormatMotif kind="frame" variant="game" />
        <span>
          <strong>Aggiungi una foto</strong>
          <small>Una foto del gruppo, con mese, anno, giorno facoltativo e didascalia.</small>
        </span>
      </summary>
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Foto del gruppo</span>
          <input
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
          />
        </label>
        <label className="field">
          <span>Didascalia (facoltativa)</span>
          <input name="caption" type="text" maxLength={140} placeholder="La gita al lago" />
        </label>
        <div className="bacheca-date-fields">
          <label className="field">
            <span>Mese</span>
            <select
              name="month"
              required
              value={month}
              onChange={(event) => {
                setMonth(Number(event.target.value));
                setDay("");
              }}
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
              onChange={(event) => {
                setYear(Number(event.target.value));
                setDay("");
              }}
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
              onChange={(event) => setDay(event.target.value)}
            >
              <option value="">Non ricordo</option>
              {Array.from({ length: maxDay }, (_, index) => index + 1).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="daily-footnote">
          Le foto restano nella Bacheca per tutto il tempo: rimuovi i dati di
          posizione e le mostri solo ai membri del gruppo.
        </p>
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending ? "Caricamento…" : "Aggiungi alla Bacheca"}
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
