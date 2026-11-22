import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { GROUP_TIME_ZONE } from "@/lib/events/time";
import type {
  Database,
  PointReason,
  TeamName,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Client = SupabaseClient<Database>;

const UNKNOWN_MEMBER = "Membro";

export type LeaderboardRow = {
  userId: string;
  displayName: string;
  score: number;
  position: number;
  isViewer: boolean;
};

export type TeamMember = {
  userId: string;
  displayName: string;
  isViewer: boolean;
};

export type TeamWeekView = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: "open" | "finalized";
  scores: Record<TeamName, number>;
  teams: Record<TeamName, TeamMember[]>;
};

export type ScoringSummary = {
  month: string;
  score: number;
  position: number;
  memberCount: number;
  team: TeamName | null;
  teamWeek: TeamWeekView;
};

export type LedgerEntry = {
  id: string;
  amount: number;
  reason: PointReason;
  note: string | null;
  createdAt: string;
};

export type SeasonBadge = {
  seasonMonth: string;
  position: number;
  score: number;
};

/** Current season month in the group timezone, shaped as YYYY-MM-01. */
export function currentSeasonMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  if (!year || !month) throw new Error("Unable to resolve the current season");

  return `${year}-${month}-01`;
}

async function runMaintenance(supabase: Client): Promise<void> {
  const [weeks, seasons] = await Promise.all([
    supabase.rpc("process_due_team_weeks"),
    supabase.rpc("close_due_seasons"),
  ]);

  if (weeks.error) throw new Error(weeks.error.message);
  if (seasons.error) throw new Error(seasons.error.message);
}

async function loadLeaderboard(
  supabase: Client,
  month?: string,
): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
    p_month: month ?? null,
  });

  if (error) throw new Error(error.message);

  return data.map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    score: row.score,
    position: row.position,
    isViewer: row.is_viewer,
  }));
}

async function loadCurrentTeamWeek(
  supabase: Client,
  userId: string,
): Promise<TeamWeekView> {
  const { data: weekId, error: weekError } =
    await supabase.rpc("ensure_current_team_week");

  if (weekError) throw new Error(weekError.message);
  if (!weekId) throw new Error("Unable to load the current team week");

  const [weekResult, assignmentResult, scoreResult] = await Promise.all([
    supabase
      .from("team_weeks")
      .select("id, starts_at, ends_at, status")
      .eq("id", weekId)
      .single(),
    supabase
      .from("team_assignments")
      .select("user_id, team")
      .eq("team_week_id", weekId),
    supabase
      .from("team_score_transactions")
      .select("team, points")
      .eq("team_week_id", weekId),
  ]);

  if (weekResult.error) throw new Error(weekResult.error.message);
  if (assignmentResult.error) throw new Error(assignmentResult.error.message);
  if (scoreResult.error) throw new Error(scoreResult.error.message);

  const assignments = assignmentResult.data;
  const userIds = assignments.map((assignment) => assignment.user_id);
  const profileResult =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };

  if (profileResult.error) throw new Error(profileResult.error.message);

  const displayNames = new Map(
    profileResult.data.map((profile) => [profile.id, profile.display_name]),
  );

  const teams: Record<TeamName, TeamMember[]> = { birre: [], salsicce: [] };
  for (const assignment of assignments) {
    teams[assignment.team].push({
      userId: assignment.user_id,
      displayName: displayNames.get(assignment.user_id) ?? UNKNOWN_MEMBER,
      isViewer: assignment.user_id === userId,
    });
  }

  teams.birre.sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));
  teams.salsicce.sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));

  const scores: Record<TeamName, number> = { birre: 0, salsicce: 0 };
  for (const score of scoreResult.data) {
    scores[score.team] += score.points;
  }

  return {
    id: weekResult.data.id,
    startsAt: weekResult.data.starts_at,
    endsAt: weekResult.data.ends_at,
    status: weekResult.data.status,
    scores,
    teams,
  };
}

/**
 * Runs due finalization, then returns the current season standings and team
 * week. Calls are idempotent, so several page loads may safely overlap.
 */
export async function getScoringOverview(): Promise<ScoringSummary> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError) throw new Error(userError.message);
  if (!userData.user) throw new Error("Authentication required");

  await runMaintenance(supabase);

  const [leaderboard, teamWeek] = await Promise.all([
    loadLeaderboard(supabase),
    loadCurrentTeamWeek(supabase, userData.user.id),
  ]);

  const ownRow = leaderboard.find((row) => row.isViewer);
  const ownTeam =
    (Object.entries(teamWeek.teams) as [TeamName, TeamMember[]][]).find(([, members]) =>
      members.some((member) => member.isViewer),
    )?.[0] ?? null;

  return {
    month: currentSeasonMonth(),
    score: ownRow?.score ?? 0,
    position: ownRow?.position ?? 0,
    memberCount: leaderboard.length,
    team: ownTeam,
    teamWeek,
  };
}

/** Rankings page: full standings plus the current team week. */
export async function getRankingOverview(): Promise<{
  month: string;
  leaderboard: LeaderboardRow[];
  teamWeek: TeamWeekView;
}> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError) throw new Error(userError.message);
  if (!userData.user) throw new Error("Authentication required");

  await runMaintenance(supabase);

  const [leaderboard, teamWeek] = await Promise.all([
    loadLeaderboard(supabase),
    loadCurrentTeamWeek(supabase, userData.user.id),
  ]);

  return { month: currentSeasonMonth(), leaderboard, teamWeek };
}

export async function getMyLedger(limit = 30): Promise<LedgerEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("point_transactions")
    .select("id, amount, reason, note, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return data.map((row) => ({
    id: row.id,
    amount: row.amount,
    reason: row.reason,
    note: row.note,
    createdAt: row.created_at,
  }));
}

export async function getMySeasonBadges(): Promise<SeasonBadge[]> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError) throw new Error(userError.message);
  if (!userData.user) throw new Error("Authentication required");

  const { data, error } = await supabase
    .from("season_badges")
    .select("season_month, position, score")
    .eq("user_id", userData.user.id)
    .order("season_month", { ascending: false })
    .limit(24);

  if (error) throw new Error(error.message);

  return data.map((row) => ({
    seasonMonth: row.season_month,
    position: row.position,
    score: row.score,
  }));
}
