"use client";

import { useEffect, useRef } from "react";

import { playSound } from "@/lib/ui/sound-effects";

type ActionState = { status: string; message?: string };

/**
 * Plays the soft tick exactly once when an action resolves. All outcomes share
 * the same sound; the hook keeps that logic out of individual forms.
 */
export function useActionSound(state: ActionState): void {
  const previous = useRef<ActionState | null>(null);

  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    if (state.status === "saved" || state.status === "success" || state.status === "error") {
      playSound();
    }
  }, [state]);
}
