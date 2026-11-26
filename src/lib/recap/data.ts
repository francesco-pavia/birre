import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { GROUP_TIME_ZONE } from "@/lib/events/time";
import { formatMonthLabel, formatWeekRange } from "@/lib/scoring/format";
import type { Database, TeamName } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import type {
  RecapData,
  RecapMember,
  SeasonRecapData,
  SeasonRankingRow,
  WeeklyRecapData,
} from "./types";

type Client = SupabaseClient<Database>;

const UNKNOWN_MEMBER = "Membro";
const TEAM_ORDER: TeamName[] = ["birre", "salsicce"];

/** Group-local calendar date, shaped as YYYY-MM-DD for the viewed-state key. */
function zurichDateKey(value: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Unable to resolve the Zurich date");
  return `${year}-${month}-${day}`;
}

async function loadDisplayNames(
  supabase: Client,
  userIds: string[],
): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds);
  if (error) throw new Error(error.message);

  return new Map(data.map((profile) => [profile.id, profile.display_name]));
}

async function loadWeeklyRecap(
  supabase: Client,
  userId: string,
  joinedAt: string,
): Promise<WeeklyRecapData | null> {
  const { data: lastWeek, error: weekError } = await supabase
    .from("team_weeks")
    .select("id, starts_at, ends_at")
    .eq("status", "finalized")
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (weekError) throw new Error(weekError.message);

  // A member who joined after the closed week cannot have taken part in it.
  if (!lastWeek || new Date(joinedAt) > new Date(lastWeek.ends_at)) return null;

  const { data: currentWeek, error: currentError } = await supabase
    .from("team_weeks")
    .select("id")
    .eq("status", "open")
    .lte("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (currentError) throw new Error(currentError.message);
  if (!currentWeek) return null;

  const [scoreResult, currentAssignments] = await Promise.all([
    supabase
      .from("team_score_transactions")
      .select("team, points")
      .eq("team_week_id", lastWeek.id),
    supabase
      .from("team_assignments")
      .select("user_id, team")
      .eq("team_week_id", currentWeek.id),
  ]);
  const firstError = scoreResult.error ?? currentAssignments.error;
  if (firstError) throw new Error(firstError.message);

  const scoreRows = scoreResult.data ?? [];
  const assignmentRows = currentAssignments.data ?? [];

  // A recap about "your new team" is only meaningful for someone assigned to it.
  if (!assignmentRows.some((assignment) => assignment.user_id === userId)) {
    return null;
  }

  const scores: Record<TeamName, number> = { birre: 0, salsicce: 0 };
  for (const score of scoreRows) scores[score.team] += score.points;

  // Equal scores are a tie: both teams are recognised, with no points changed.
  const winners: TeamName[] =
    scores.birre === scores.salsicce
      ? [...TEAM_ORDER]
      : scores.birre > scores.salsicce
        ? ["birre"]
        : ["salsicce"];

  const names = await loadDisplayNames(
    supabase,
    assignmentRows.map((assignment) => assignment.user_id),
  );
  const teams: Record<TeamName, RecapMember[]> = { birre: [], salsicce: [] };
  for (const assignment of assignmentRows) {
    teams[assignment.team].push({
      userId: assignment.user_id,
      displayName: names.get(assignment.user_id) ?? UNKNOWN_MEMBER,
      isViewer: assignment.user_id === userId,
    });
  }
  for (const team of TEAM_ORDER) {
    teams[team].sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));
  }

  return {
    kind: "week",
    periodKey: zurichDateKey(lastWeek.starts_at),
    weekRange: formatWeekRange(lastWeek.starts_at, lastWeek.ends_at),
    winners,
    scores,
    teams,
  };
}

async function loadSeasonRecap(
  supabase: Client,
  userId: string,
  joinedAt: string,
): Promise<SeasonRecapData | null> {
  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select("month_start, month_end")
    .eq("status", "closed")
    .order("month_start", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (seasonError) throw new Error(seasonError.message);

  // Dates compare lexicographically in YYYY-MM-DD form.
  if (!season || joinedAt.slice(0, 10) > season.month_end) return null;

  const { data: badges, error: badgeError } = await supabase
    .from("season_badges")
    .select("user_id, position, score")
    .eq("season_month", season.month_start)
    .order("position", { ascending: true })
    .order("score", { ascending: false });
  if (badgeError) throw new Error(badgeError.message);
  if (badges.length === 0) return null;

  const names = await loadDisplayNames(
    supabase,
    badges.map((badge) => badge.user_id),
  );
  const ranking: SeasonRankingRow[] = badges.map((badge) => ({
    userId: badge.user_id,
    displayName: names.get(badge.user_id) ?? UNKNOWN_MEMBER,
    isViewer: badge.user_id === userId,
    position: badge.position,
    score: badge.score,
  }));

  return {
    kind: "season",
    periodKey: season.month_start.slice(0, 10),
    monthLabel: formatMonthLabel(season.month_start),
    ranking,
  };
}

async function loadPendingRecaps(userId: string, joinedAt: string): Promise<RecapData[]> {
  if (!userId || !joinedAt) return [];

  const supabase = await createClient();
  const { data: seenRows, error: seenError } = await supabase
    .from("recap_views")
    .select("kind, period_key")
    .eq("user_id", userId);
  if (seenError) {
    console.error("[recap] unable to load viewed markers:", seenError.message);
    return [];
  }
  const seen = new Set(seenRows.map((row) => `${row.kind}:${row.period_key}`));

  const recaps: RecapData[] = [];

  try {
    const weekly = await loadWeeklyRecap(supabase, userId, joinedAt);
    if (weekly && !seen.has(`week:${weekly.periodKey}`)) recaps.push(weekly);
  } catch (error) {
    console.error("[recap] weekly recap unavailable:", error);
  }

  try {
    const season = await loadSeasonRecap(supabase, userId, joinedAt);
    if (season && !seen.has(`season:${season.periodKey}`)) recaps.push(season);
  } catch (error) {
    console.error("[recap] season recap unavailable:", error);
  }

  return recaps;
}

/** Pending recaps in display order: weekly first, season finale second. */
export const getPendingRecaps = cache(loadPendingRecaps);
