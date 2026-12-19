import "server-only";

import { createClient } from "@/lib/supabase/server";

export type BirreUpLeaderRow = {
  userId: string;
  displayName: string;
  bestAltitude: number;
  bestTimeMs: number | null;
  position: number;
  isViewer: boolean;
};

type LeaderboardRpcRow = {
  user_id: string;
  display_name: string;
  best_altitude: number;
  best_time_ms: number | null;
  salsicce: number;
  position: number;
  is_viewer: boolean;
};

/** Returns an empty list until the migration is applied, so old builds keep working. */
export async function getBirreUpLeaderboard(): Promise<BirreUpLeaderRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("birre_up_leaderboard");
    if (error) throw error;
    return (data as LeaderboardRpcRow[]).map((row) => ({
      userId: row.user_id,
      displayName: row.display_name,
      bestAltitude: row.best_altitude,
      bestTimeMs: row.best_time_ms,
      position: row.position,
      isViewer: row.is_viewer,
    }));
  } catch {
    return [];
  }
}
