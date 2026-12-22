"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { createClient } from "@/lib/supabase/browser";

const SHARED_TABLES = [
  "daily_activities",
  "team_week_challenges",
  "team_score_transactions",
  "team_challenge_contributions",
  "special_games",
  "game_invitations",
  "game_participants",
  "game_bets",
  "game_votes",
  "game_ledger_events",
  "game_santa_assignments",
  "game_santa_guesses",
  "game_intesa_state",
  "point_transactions",
  "group_activity_tick",
  "cronache",
  "memory_board_photos",
  "birropoly_games",
  "birropoly_players",
  "birropoly_teams",
  "birropoly_properties",
  "birropoly_dice_rolls",
  "birropoly_auctions",
  "birropoly_bids",
  "birropoly_trades",
  "birropoly_votes",
  "birropoly_events",
  "birropoly_presence",
  "birrevision_games",
  "birrevision_players",
  "birrevision_rounds",
  "birrevision_events",
] as const;

/**
 * Keeps open tabs in sync with group data. Events are used only as a signal to
 * re-fetch through the normal server-rendered path; no row data is read from
 * the socket, and RLS filters owner-scoped rows to their owner. If Realtime is
 * unavailable, focus and visibility refresh still keep the screens current.
 */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const refreshSoon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    const channel = supabase.channel("birre-shared-changes");
    for (const table of SHARED_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        refreshSoon,
      );
    }
    channel.subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") refreshSoon();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
