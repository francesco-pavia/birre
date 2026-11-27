"use client";

import { useEffect, useRef } from "react";

import { playSound, type SoundEffect } from "@/lib/ui/sound-effects";

type ActionState = { status: string; message?: string };

/**
 * Plays the confirmation or error effect exactly once when an action resolves.
 * The sound logic stays here and in the service, not in individual forms.
 */
export function useActionSound(
  state: ActionState,
  successSound: SoundEffect = "confirm",
): void {
  const previous = useRef<ActionState | null>(null);

  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    if (state.status === "saved" || state.status === "success") {
      playSound(successSound);
    } else if (state.status === "error") {
      playSound("error");
    }
  }, [state, successSound]);
}
