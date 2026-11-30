"use client";

import { useEffect, useRef } from "react";

import { celebrateBirre } from "@/lib/ui/birre-reward";

/**
 * Watches the newest streak bonus. The first render stays silent; any later
 * bonus announces a 50 Birre gain to the shared animation layer. Watching the
 * id (not a sum) keeps the trigger correct when older rows leave the ledger
 * window fetched by the layout.
 */
export function StreakRewardWatcher({ latestBonusId }: { latestBonusId: string | null }) {
  const previous = useRef(latestBonusId);

  useEffect(() => {
    const last = previous.current;
    previous.current = latestBonusId;
    if (last === null || latestBonusId === null || latestBonusId === last) return;
    celebrateBirre({ amount: 50, reason: "streak_bonus" });
  }, [latestBonusId]);

  return null;
}
