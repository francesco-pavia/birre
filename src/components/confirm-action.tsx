"use client";

import { useId, useRef, useState, useTransition } from "react";

import { playSound, type SoundEffect } from "@/lib/ui/sound-effects";

type StateWithMessage = { status: string; message?: string };

type ConfirmActionProps<S extends StateWithMessage> = {
  action: (previous: S, formData: FormData) => Promise<S>;
  initial: S;
  label: string;
  confirmLabel: string;
  description: string;
  fields: Record<string, string>;
  className?: string;
  successStatuses?: string[];
  successSound?: SoundEffect;
};

/** Native dialog gives focus trapping and Escape handling for free. */
export function ConfirmAction<S extends StateWithMessage>({
  action,
  initial,
  label,
  confirmLabel,
  description,
  fields,
  className = "text-link danger",
  successStatuses = ["success", "saved"],
  successSound = "confirm",
}: ConfirmActionProps<S>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setError(null);
    dialogRef.current?.showModal();
  }

  function confirm() {
    startTransition(async () => {
      const data = new FormData();
      for (const [name, value] of Object.entries(fields)) data.set(name, value);

      const result = await action(initial, data);
      if (successStatuses.includes(result.status)) {
        playSound(successSound);
        dialogRef.current?.close();
      } else {
        playSound("error");
        setError(result.message ?? "Operazione non riuscita. Riprova.");
      }
    });
  }

  return (
    <>
      <button className={className} type="button" onClick={open}>
        {label}
      </button>
      <dialog className="confirm-dialog" ref={dialogRef} aria-labelledby={titleId}>
        <h2 id={titleId}>{label}</h2>
        <p>{description}</p>
        {error ? (
          <p className="auth-alert" role="alert">
            {error}
          </p>
        ) : null}
        <div className="review-buttons">
          <button className="button button-outline" type="button" autoFocus onClick={() => dialogRef.current?.close()} disabled={pending}>
            Annulla
          </button>
          <button className="button button-danger" type="button" onClick={confirm} disabled={pending}>
            {pending ? "Un momento…" : confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
