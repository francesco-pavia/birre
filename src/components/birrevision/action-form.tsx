"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, type ReactNode } from "react";

import { BIRREVISION_INITIAL_STATE, type BirrevisionActionState } from "@/lib/birrevision/types";
import { useActionSound } from "@/lib/ui/use-action-sound";

export type BirrevisionAction = (
  previous: BirrevisionActionState,
  form: FormData,
) => Promise<BirrevisionActionState>;

type Button = {
  label: string;
  name?: string;
  value?: string;
  outline?: boolean;
  disabled?: boolean;
};

export function BirrevisionActionForm({
  action,
  gameId,
  fields = [],
  buttons,
  children,
  compact = false,
  onResolved,
}: {
  action: BirrevisionAction;
  gameId?: string;
  fields?: { name: string; value: string }[];
  buttons: Button[];
  children?: ReactNode;
  compact?: boolean;
  onResolved?: (state: BirrevisionActionState) => void;
}) {
  const [state, formAction, pending] = useActionState(action, BIRREVISION_INITIAL_STATE);
  const router = useRouter();
  useActionSound(state);

  useEffect(() => {
    if (state.status === "idle") return;
    onResolved?.(state);
    if (state.status === "saved") {
      if (state.createdGameId) {
        router.push(`/play/birrevision/${state.createdGameId}`);
      } else if (!state.state) {
        router.refresh();
      }
    }
  }, [state, onResolved, router]);

  return (
    <form action={formAction} className={compact ? "brv-inline-form" : "form-stack"}>
      {gameId ? <input type="hidden" name="game_id" value={gameId} /> : null}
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
