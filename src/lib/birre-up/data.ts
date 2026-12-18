import "server-only";

import { createClient } from "@/lib/supabase/server";

export type BirreUpLeaderRow = {
  userId: string;
  displayName: string;
  bestAltitude: number;
  bestTimeMs: number | null;
  salsicce: number;
  position: number;
  isViewer: boolean;
};

export type BirreUpStats = {
  bestAltitude: number;
  totalRuns: number;
  totalSalsicce: number;
  lastRun: {
    maxAltitude: number;
    durationMs: number;
    salsicce: number;
    falls: number;
    zonesCompleted: number;
    birreAwarded: number;
    personalRecord: boolean;
  } | null;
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

type RunRow = {
  max_altitude: number;
  duration_ms: number;
  salsicce: number;
  falls: number;
  zones_completed: number;
  birre_awarded: number;
  personal_record: boolean;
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
      salsicce: row.salsicce,
      position: row.position,
      isViewer: row.is_viewer,
    }));
  } catch {
    return [];
  }
}

export async function getBirreUpStats(): Promise<BirreUpStats> {
  const empty: BirreUpStats = {
    bestAltitude: 0,
    totalRuns: 0,
    totalSalsicce: 0,
    lastRun: null,
  };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("birre_up_runs")
      .select("max_altitude, duration_ms, salsicce, falls, zones_completed, birre_awarded, personal_record")
      .order("finished_at", { ascending: false });
    if (error) throw error;
    const runs = (data ?? []) as RunRow[];
    if (runs.length === 0) return empty;
    const first = runs[0]!;
    return {
      bestAltitude: runs.reduce((best, run) => Math.max(best, run.max_altitude), 0),
      totalRuns: runs.length,
      totalSalsicce: runs.reduce((total, run) => total + run.salsicce, 0),
      lastRun: {
        maxAltitude: first.max_altitude,
        durationMs: first.duration_ms,
        salsicce: first.salsicce,
        falls: first.falls,
        zonesCompleted: first.zones_completed,
        birreAwarded: first.birre_awarded,
        personalRecord: first.personal_record,
      },
    };
  } catch {
    return empty;
  }
}
