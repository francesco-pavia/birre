import type { RecapKind, TeamName } from "@/lib/supabase/database.types";

export type RecapMember = {
  userId: string;
  displayName: string;
  isViewer: boolean;
};

export type WeeklyRecapData = {
  kind: "week";
  /** The finalized week's Zurich Monday date, used as the viewed-state key. */
  periodKey: string;
  weekRange: string;
  winners: TeamName[];
  scores: Record<TeamName, number>;
  teams: Record<TeamName, RecapMember[]>;
};

export type SeasonRankingRow = RecapMember & {
  position: number;
  score: number;
};

export type SeasonRecapData = {
  kind: "season";
  /** The closed season's month-start date, used as the viewed-state key. */
  periodKey: string;
  monthLabel: string;
  ranking: SeasonRankingRow[];
};

export type RecapData = WeeklyRecapData | SeasonRecapData;

export type { RecapKind };
