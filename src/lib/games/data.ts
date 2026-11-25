import "server-only";

import { cache } from "react";

import type {
  GameInviteStatus,
  GameKind,
  GameStatus,
  Json,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type GameView = {
  id: string;
  kind: GameKind;
  title: string;
  status: GameStatus;
  prize: number | null;
  options: string[];
  closesAt: string | null;
  closedAt: string | null;
  winningOption: number | null;
  refunded: boolean;
  isCreator: boolean;
  participants: number;
  participantIds: string[];
  creatorPlays: boolean;
  winnerId: string | null;
  myInvite: GameInviteStatus | null;
  myRole: "impostor" | "member" | null;
  myBet: { option: number; stake: number } | null;
  myNet: number;
  myVote: string | null;
  myAssignment: string | null;
  myGuess: string | null;
  santaRegistered: number;
  santaAssignmentsReady: boolean;
};

export type BetOdd = {
  optionIndex: number;
  label: string;
  bettors: number;
  stake: number;
  share: number;
};

export type ImpostorReveal = {
  revealed: boolean;
  impostorId: string | null;
  votes: { voter: string; target: string }[];
  participants: string[];
};

export type SantaReveal = {
  revealed: boolean;
  prize: number;
  assignments: { giver: string; recipient: string }[];
  guesses: { guesser: string; target: string; correct: boolean }[];
  winners: string[];
};

export type GamesView = {
  games: GameView[];
  odds: Record<string, BetOdd[]>;
  reveals: Record<string, ImpostorReveal>;
  santaReveals: Record<string, SantaReveal>;
  members: { id: string; displayName: string }[];
  balance: number;
  viewerId: string;
};

export type StartedGame = {
  id: string;
  title: string;
  kind: GameKind;
  status: GameStatus;
  creatorId: string;
  participants: number;
};

/** Started games for an Administrator, independent of who created them. */
async function loadStartedGames(): Promise<StartedGame[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_started_games");
  if (error) throw new Error(error.message);

  return data.map((row) => ({
    id: row.game_id,
    title: row.title,
    kind: row.kind,
    status: row.status,
    creatorId: row.creator_id,
    participants: row.participants,
  }));
}

function record(value: Json | undefined): Record<string, Json | undefined> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function text(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function num(value: Json | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function bool(value: Json | undefined): boolean {
  return value === true;
}

function parseGame(value: Json): GameView | null {
  const row = record(value);
  if (!row) return null;

  const id = text(row.id);
  const kind = text(row.kind);
  const title = text(row.title);
  const status = text(row.status);

  if (
    !id ||
    !title ||
    (kind !== "bet" && kind !== "wheel" && kind !== "impostor" && kind !== "secret_santa") ||
    !status ||
    !["inviting", "active", "closed", "finished", "cancelled", "voided"].includes(status)
  ) {
    return null;
  }

  const bet = record(row.myBet);
  const myInvite = text(row.myInvite);
  const myRole = text(row.myRole);

  return {
    id,
    kind,
    title,
    status: status as GameStatus,
    prize: num(row.prize),
    options: Array.isArray(row.options)
      ? row.options.filter((option): option is string => typeof option === "string")
      : [],
    closesAt: text(row.closesAt),
    closedAt: text(row.closedAt),
    winningOption: num(row.winningOption),
    refunded: bool(row.refunded),
    isCreator: bool(row.isCreator),
    participants: num(row.participants) ?? 0,
    participantIds: Array.isArray(row.participantIds)
      ? row.participantIds.filter((id): id is string => typeof id === "string")
      : [],
    creatorPlays: bool(row.creatorPlays),
    winnerId: text(row.winnerId),
    myInvite:
      myInvite === "pending" ||
      myInvite === "accepted" ||
      myInvite === "declined" ||
      myInvite === "expired"
        ? myInvite
        : null,
    myRole: myRole === "impostor" || myRole === "member" ? myRole : null,
    myBet: bet
      ? {
          option: num(bet.option) ?? 0,
          stake: num(bet.stake) ?? 0,
        }
      : null,
    myNet: num(row.myNet) ?? 0,
    myVote: text(row.myVote),
    myAssignment: text(row.myAssignment),
    myGuess: text(row.myGuess),
    santaRegistered: num(row.santaRegistered) ?? 0,
    santaAssignmentsReady: bool(row.santaAssignmentsReady),
  };
}

function parseReveal(value: Json | null): ImpostorReveal {
  const row = record(value ?? undefined);
  if (!row || !bool(row.revealed)) {
    return { revealed: false, impostorId: null, votes: [], participants: [] };
  }

  return {
    revealed: true,
    impostorId: text(row.impostorId),
    votes: Array.isArray(row.votes)
      ? row.votes.flatMap((entry) => {
          const vote = record(entry);
          const voter = vote && text(vote.voter);
          const target = vote && text(vote.target);
          return voter && target ? [{ voter, target }] : [];
        })
      : [],
    participants: Array.isArray(row.participants)
      ? row.participants.filter((id): id is string => typeof id === "string")
      : [],
  };
}

function parseSantaReveal(value: Json | null): SantaReveal {
  const row = record(value ?? undefined);
  if (!row || !bool(row.revealed)) {
    return { revealed: false, prize: 0, assignments: [], guesses: [], winners: [] };
  }

  return {
    revealed: true,
    prize: num(row.prize) ?? 50,
    assignments: Array.isArray(row.assignments)
      ? row.assignments.flatMap((entry) => {
          const pair = record(entry);
          const giver = pair && text(pair.giver);
          const recipient = pair && text(pair.recipient);
          return giver && recipient ? [{ giver, recipient }] : [];
        })
      : [],
    guesses: Array.isArray(row.guesses)
      ? row.guesses.flatMap((entry) => {
          const guess = record(entry);
          const guesser = guess && text(guess.guesser);
          const target = guess && text(guess.target);
          return guesser && target
            ? [{ guesser, target, correct: bool(guess?.correct) }]
            : [];
        })
      : [],
    winners: Array.isArray(row.winners)
      ? row.winners.filter((id): id is string => typeof id === "string")
      : [],
  };
}

/** All games involving the viewer, plus the data needed to play them. */
async function loadGamesOverview(): Promise<GamesView> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw new Error(userError.message);
  if (!user) throw new Error("Authentication required");

  const [gamesResult, membershipResult, ledgerResult] = await Promise.all([
    supabase.rpc("get_my_games"),
    supabase
      .from("memberships")
      .select("user_id")
      .eq("status", "active"),
    supabase.from("point_transactions").select("amount"),
  ]);

  if (gamesResult.error) throw new Error(gamesResult.error.message);
  if (membershipResult.error) throw new Error(membershipResult.error.message);
  if (ledgerResult.error) throw new Error(ledgerResult.error.message);

  const games = Array.isArray(gamesResult.data)
    ? gamesResult.data.flatMap((entry) => {
        const game = parseGame(entry);
        return game ? [game] : [];
      })
    : [];

  const userIds = membershipResult.data.map((membership) => membership.user_id);
  const profileResult =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };
  if (profileResult.error) throw new Error(profileResult.error.message);

  const names = new Map(
    profileResult.data.map((profile) => [profile.id, profile.display_name]),
  );
  const members = userIds.map((id) => ({ id, displayName: names.get(id) ?? "Membro" }));

  const odds: Record<string, BetOdd[]> = {};
  const reveals: Record<string, ImpostorReveal> = {};
  const santaReveals: Record<string, SantaReveal> = {};

  await Promise.all(
    games.map(async (game) => {
      if (game.kind === "bet") {
        const { data, error } = await supabase.rpc("get_bet_odds", {
          p_game_id: game.id,
        });
        if (error) throw new Error(error.message);
        odds[game.id] = data.map((row) => ({
          optionIndex: row.option_index,
          label: row.label,
          bettors: row.bettors,
          stake: row.stake,
          share: Number(row.share),
        }));
      }

      if (game.kind === "impostor" && game.status === "finished") {
        const { data, error } = await supabase.rpc("get_impostor_reveal", {
          p_game_id: game.id,
        });
        if (error) throw new Error(error.message);
        reveals[game.id] = parseReveal(data);
      }

      if (game.kind === "secret_santa" && game.status === "finished") {
        const { data, error } = await supabase.rpc("get_santa_reveal", {
          p_game_id: game.id,
        });
        if (error) throw new Error(error.message);
        santaReveals[game.id] = parseSantaReveal(data);
      }
    }),
  );

  const balance = ledgerResult.data.reduce((sum, row) => sum + row.amount, 0);

  return { games, odds, reveals, santaReveals, members, balance, viewerId: user.id };
}

export const getGamesOverview = cache(loadGamesOverview);
export const getStartedGames = cache(loadStartedGames);
