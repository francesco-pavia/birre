"use client";

import { useActionState } from "react";

import { completeOnboarding, type OnboardingState } from "./actions";

const initialState: OnboardingState = { status: "idle" };

type OnboardingFormProps = {
  invite: string | null;
  defaultDisplayName: string;
  isCreator: boolean;
};

export function OnboardingForm({
  invite,
  defaultDisplayName,
  isCreator,
}: OnboardingFormProps) {
  const [state, formAction, pending] = useActionState(completeOnboarding, initialState);

  return (
    <form action={formAction} className="auth-form">
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}

      <label className="field">
        <span>Nome visualizzato</span>
        <input
          name="displayName"
          type="text"
          autoComplete="nickname"
          required
          maxLength={50}
          defaultValue={defaultDisplayName}
          placeholder="Come ti chiamano gli amici"
        />
      </label>

      <label className="field">
        <span>Bio <small>(facoltativa)</small></span>
        <textarea
          name="bio"
          maxLength={500}
          rows={3}
          placeholder="Due righe su di te, se ti va."
        />
      </label>

      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : null}

      <button className="button button-dark full-width" type="submit" disabled={pending}>
        {pending ? "Un attimo…" : isCreator ? "Crea il gruppo" : "Entra nel gruppo"}
      </button>

      <p className="auth-note">
        Il nome è obbligatorio. Bio e foto profilo potrai aggiungerle anche dopo.
      </p>
    </form>
  );
}
