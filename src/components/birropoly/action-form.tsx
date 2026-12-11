"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, type ReactNode } from "react";

import { newKey } from "@/lib/birropoly/config";
import { BIRROPOLY_INITIAL_STATE, type BirropolyActionState } from "@/lib/birropoly/types";
import { playSound, type SoundEffect } from "@/lib/ui/sound-effects";
import { useActionSound } from "@/lib/ui/use-action-sound";

export type BirropolyAction = (
  previous: BirropolyActionState,
  form: FormData,
) => Promise<BirropolyActionState>;

type Button = {
  label: string;
  name?: string;
  value?: string;
  outline?: boolean;
  disabled?: boolean;
};

export function BirropolyActionForm({
  action,
  gameId,
  fields = [],
  buttons,
  children,
  compact = false,
  onResolved,
  onStart,
  sound,
}: {
  action: BirropolyAction;
  gameId?: string;
  fields?: { name: string; value: string }[];
  buttons: Button[];
  children?: ReactNode;
  compact?: boolean;
  onResolved?: (state: BirropolyActionState) => void;
  onStart?: () => void;
  sound?: SoundEffect;
}) {
  const [state, formAction, pending] = useActionState(
    async (previous: BirropolyActionState, formData: FormData) => {
      const result = await action(previous, formData);
      onResolved?.(result);
      return result;
    },
    BIRROPOLY_INITIAL_STATE,
  );
  const router = useRouter();
  useActionSound(state);

  useEffect(() => {
    if (state.status === "idle") return;
    if (state.status === "saved") {
      if (sound) playSound(sound);
      if (state.createdGameId) {
        router.push(`/play/birropoly/${state.createdGameId}`);
      } else if (!state.state) {
        router.refresh();
      }
    }
  }, [state, sound, router]);

  return (
    <form
      action={formAction}
      className={compact ? "birro-inline-form" : "form-stack"}
      onSubmit={(event) => {
        onStart?.();
        const field = event.currentTarget.elements.namedItem("idempotency_key");
        if (field instanceof HTMLInputElement) field.value = newKey();
      }}
    >
      {gameId ? <input type="hidden" name="game_id" value={gameId} /> : null}
      <input type="hidden" name="idempotency_key" defaultValue={newKey()} />
      {fields.map((field) => (
        <input key={`${field.name}-${field.value}`} type="hidden" name={field.name} value={field.value} />
      ))}
      {children}
      <div className="review-buttons">
        {buttons.map((button) => (
          <button
            key={button.label}
            type="submit"
            className={`button ${button.outline ? "button-outline" : "button-dark"}`}
            name={button.name}
            value={button.value}
            disabled={pending || button.disabled}
          >
            {pending ? "…" : button.label}
          </button>
        ))}
      </div>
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
