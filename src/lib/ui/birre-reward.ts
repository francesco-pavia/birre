"use client";

import { useEffect, useRef } from "react";

import type { PointReason } from "@/lib/supabase/database.types";
import { resumeSoundContext } from "@/lib/ui/sound-effects";

export type BirreReward = { amount: number; reason: PointReason };

/** Cross-tree signals: one for a reward, one for the end of the cold-start gate. */
export const BIRRE_REWARD_EVENT = "birre:reward";
export const APP_READY_EVENT = "birre:app-ready";

/**
 * Announces a reward to the global animation layer. This never awards points:
 * callers pass an amount that the server already credited and surfaced to the UI.
 */
export function celebrateBirre(reward: BirreReward): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(reward.amount) || reward.amount <= 0) return;
  resumeSoundContext();
  window.dispatchEvent(new CustomEvent<BirreReward>(BIRRE_REWARD_EVENT, { detail: reward }));
}

/**
 * Watches a value that is already rendered by a game component and celebrates
 * increases only. The first value is ignored, so hydration and unchanged
 * refreshes never replay an old reward.
 */
export function useBirreReward(value: number | null | undefined, reason: PointReason): void {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    const current = typeof value === "number" && Number.isFinite(value) ? value : null;
    const last = previous.current;
    previous.current = current;
    if (last !== null && current !== null && current > last) {
      celebrateBirre({ amount: current - last, reason });
    }
  }, [value, reason]);
}
