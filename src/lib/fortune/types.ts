import type { FortuneOutcome } from "@/lib/supabase/database.types";

export type FortuneSpin = {
  id: string;
  outcome: FortuneOutcome;
  probability: number;
  balanceBefore: number;
  balanceAfter: number;
  delta: number;
  spunAt: string;
  nextSpinAt: string;
};

/** The RPC result adds the slice index the UI must stop on. */
export type FortuneResult = FortuneSpin & { segmentIndex: number };

export const FORTUNE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** True when a stored spin still blocks a new one, using the server timestamp. */
export function isFortuneCoolingDown(nextSpinAt: string | null, now: number = Date.now()): boolean {
  if (!nextSpinAt) return false;
  const end = new Date(nextSpinAt).getTime();
  return Number.isFinite(end) && now < end;
}
