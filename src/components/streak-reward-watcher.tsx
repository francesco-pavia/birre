"use client";

import { useBirreReward } from "@/lib/ui/birre-reward";

/**
 * Watches the member's recent streak bonuses. The birth of a new 50 Birre row
 * announces the reward to the shared animation layer; the first render stays
 * silent so hydration and unchanged refreshes do not replay it.
 */
export function StreakRewardWatcher({ total }: { total: number }) {
  useBirreReward(total, "streak_bonus");
  return null;
}
