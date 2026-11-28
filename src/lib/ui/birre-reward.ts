"use client";

import { useEffect, useRef } from "react";

import type { PointReason } from "@/lib/supabase/database.types";
import { playSoundWhenReady, resumeSoundContext } from "@/lib/ui/sound-effects";

export type BirreReward = { amount: number; reason: PointReason };

/** Cross-tree signals: one for a reward, one for the end of the cold-start gate. */
export const BIRRE_REWARD_EVENT = "birre:reward";
export const APP_READY_EVENT = "birre:app-ready";

/**
 * Announces a Birre movement to the global animation layer. Negative amounts
 * are losses and animate differently; this never awards points itself.
 */
export function celebrateBirre(reward: BirreReward): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(reward.amount) || reward.amount === 0) return;
  resumeSoundContext();
  // Play here, in the same tick as the announcement, so the sound lands with
  // the `+X 🍺` text instead of waiting for the animation layer to render.
  playSoundWhenReady(reward.amount < 0 ? "loss" : "coin");
  window.dispatchEvent(new CustomEvent<BirreReward>(BIRRE_REWARD_EVENT, { detail: reward }));
}

/**
 * Watches a value that is already rendered by a component and celebrates any
 * change. `reason` is used for gains, `lossReason` for decreases; use a negated
 * value (for example `-stake`) when a higher number means a smaller balance.
 * The first value is ignored, so hydration and unchanged refreshes stay silent.
 */
export function useBirreReward(
  value: number | null | undefined,
  reason: PointReason,
  lossReason: PointReason = reason,
): void {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    const current = typeof value === "number" && Number.isFinite(value) ? value : null;
    const last = previous.current;
    previous.current = current;
    if (last === null || current === null || current === last) return;
    const difference = current - last;
    celebrateBirre({
      amount: difference,
      reason: difference > 0 ? reason : lossReason,
    });
  }, [value, reason, lossReason]);
}
