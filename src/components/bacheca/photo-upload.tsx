"use client";

import { useState, useTransition, type FormEvent } from "react";

import { FormatMotif } from "@/components/format-motif";
import {
  addMemoryBoardPhoto,
  type BachecaActionState,
} from "@/lib/bacheca/actions";
import { MONTH_NAMES, photoYears } from "@/lib/daily/format";
import { resizeForUpload } from "@/lib/daily/resize";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: BachecaActionState = { status: "idle" };

export function PhotoUpload() {
  const [state, setState] = useState<BachecaActionState>(INITIAL);
  const [pending, startTransition] = useTransition();
  useActionSound(state);
  const now = new Date();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = new FormData(form);
    const prepared = new FormData();
    prepared.set("caption", String(raw.get("caption") ?? ""));
    prepared.set("month", String(raw.get("month") ?? ""));
    prepared.set("year", String(raw.get("year") ?? ""));

    const file = raw.get("photo");
    if (!(file instanceof File) || file.size === 0) {
      setState({ status: "error", message: "Scegli una foto del gruppo." });
      return;
    }

    startTransition(async () => {
      prepared.set("photo", await resizeForUpload(file), "photo.jpg");
      const result = await addMemoryBoardPhoto(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    });
  }

  return (
    <details className="bacheca-add">
      <summary>
        <FormatMotif kind="frame" variant="game" />
        <span>
          <strong>Aggiungi una foto</strong>
          <small>Una foto del gruppo, con mese e anno e una breve didascalia.</small>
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
            <select name="month" required defaultValue={now.getMonth() + 1}>
              {MONTH_NAMES.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Anno</span>
            <select name="year" required defaultValue={now.getFullYear()}>
              {photoYears(now).map((year) => (
                <option key={year} value={year}>
                  {year}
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
