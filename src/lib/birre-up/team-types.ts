import type { TeamName } from "@/lib/supabase/database.types";

export type TeamMatchPlayer = {
  userId: string;
  team: TeamName;
  ready: boolean;
  maxAltitude: number;
  salsicce: number;
  portalReached: boolean;
  lastSeenAt: string;
};

export type TeamMatchState = {
  matchId: string;
  code: string;
  hostId: string;
  durationSeconds: number;
  status: "lobby" | "active" | "finished" | "cancelled";
  startsAt: string | null;
  endsAt: string | null;
  winnerTeam: TeamName | null;
  viewerTeam: TeamName | null;
  players: TeamMatchPlayer[];
};

export type TeamActionResult =
  | { ok: true; state: TeamMatchState }
  | { ok: false; error: string };
