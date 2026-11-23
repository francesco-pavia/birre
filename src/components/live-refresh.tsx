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
] as const;

/**
 * Keeps open tabs in sync with shared group data. Events are used only as a
 * signal to re-fetch through the normal server-rendered path; no row data is
 * read from the socket, and RLS decides which events a member receives.
 * If Realtime is unavailable, focus refresh still keeps the screens current.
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

    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
