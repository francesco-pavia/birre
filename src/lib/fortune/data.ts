import "server-only";

import { cache } from "react";

import { isFortuneOutcome } from "@/lib/fortune/parse";
import type { FortuneSpin } from "@/lib/fortune/types";
import { getScoringOverview } from "@/lib/scoring/data";
import { createClient } from "@/lib/supabase/server";

export type { FortuneResult, FortuneSpin } from "@/lib/fortune/types";
export { FORTUNE_COOLDOWN_MS, isFortuneCoolingDown } from "@/lib/fortune/types";

export type FortuneOverview = {
  /** Birre of the active month — the balance the wheel uses. */
  balance: number;
  teamLabel: string | null;
  lastSpin: FortuneSpin | null;
};

async function loadFortuneOverview(): Promise<FortuneOverview> {
  const supabase = await createClient();
  const [scoring, spins] = await Promise.all([
    getScoringOverview(),
    supabase
      .from("daily_wheel_spins")
      .select(
        "id, outcome, probability, balance_before, balance_after, delta, spun_at, next_spin_at",
      )
      .order("spun_at", { ascending: false })
      .limit(1),
  ]);

  if (spins.error) throw new Error(spins.error.message);

  const row = spins.data[0];
  const lastSpin =
    row && isFortuneOutcome(row.outcome)
      ? {
          id: row.id,
          outcome: row.outcome,
          probability: Number(row.probability),
          balanceBefore: Number(row.balance_before),
          balanceAfter: Number(row.balance_after),
          delta: row.delta,
          spunAt: row.spun_at,
          nextSpinAt: row.next_spin_at,
        }
      : null;

  return {
    balance: scoring.score,
    teamLabel:
      scoring.team === "birre"
        ? "Birra"
        : scoring.team === "salsicce"
          ? "Salsiccia"
          : null,
    lastSpin,
  };
}

export const getFortuneOverview = cache(loadFortuneOverview);
