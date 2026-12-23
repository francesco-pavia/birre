import type { Json } from "@/lib/supabase/database.types";

import type {
  BirrevisionActionState,
  BirrevisionAnswerView,
  BirrevisionCategory,
  BirrevisionEvent,
  BirrevisionLeaderEntry,
  BirrevisionPlayer,
  BirrevisionReveal,
  BirrevisionRound,
  BirrevisionRoundStatus,
  BirrevisionStanding,
  BirrevisionState,
  BirrevisionVisibleAnswer,
} from "./types";

type Obj = Record<string, Json | undefined>;

function obj(value: Json | undefined): Obj | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Obj;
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

function plain(value: Json | undefined): Record<string, unknown> {
  const parsed = obj(value);
  return parsed ? (parsed as Record<string, unknown>) : {};
}

const ROUND_STATUSES: BirrevisionRoundStatus[] = [
  "upcoming",
  "scheduled",
  "playing",
  "revealed",
  "voided",
];

function parsePlayer(value: Json): BirrevisionPlayer | null {
  const row = obj(value);
  if (!row) return null;
  const userId = text(row.userId);
  if (!userId) return null;
  return {
    userId,
    displayName: text(row.displayName) ?? "Giocatore",
    ready: bool(row.ready),
    salsicce: num(row.salsicce) ?? 0,
    online: bool(row.online),
    isHost: bool(row.isHost),
    answeredCount: num(row.answeredCount) ?? 0,
  };
}

function parseRound(value: Json): BirrevisionRound | null {
  const row = obj(value);
  if (!row) return null;
  const id = text(row.id);
  if (!id) return null;
  const status = text(row.status);
  return {
    id,
    roundNo: num(row.roundNo) ?? 0,
    status: ROUND_STATUSES.includes(status as BirrevisionRoundStatus)
      ? (status as BirrevisionRoundStatus)
      : "upcoming",
    startAt: text(row.startAt),
    revealAt: text(row.revealAt),
    clipUrl: text(row.clipUrl),
    clipOffsetSeconds: num(row.clipOffsetSeconds),
    clipDurationSeconds: num(row.clipDurationSeconds),
    answerSeconds: num(row.answerSeconds) ?? 30,
  };
}

function parseReveals(value: Json | undefined): Record<string, BirrevisionReveal> {
  const row = obj(value);
  if (!row) return {};
  const out: Record<string, BirrevisionReveal> = {};
  for (const [key, item] of Object.entries(row)) {
    const entry = obj(item);
    if (!entry) continue;
    const title = text(entry.title);
    const artist = text(entry.artist);
    if (title && artist) out[key] = { title, artist };
  }
  return out;
}

function parseMyAnswers(value: Json | undefined): Record<string, BirrevisionAnswerView> {
  const row = obj(value);
  if (!row) return {};
  const out: Record<string, BirrevisionAnswerView> = {};
  for (const [key, item] of Object.entries(row)) {
    const entry = obj(item);
    if (!entry) continue;
    const title = text(entry.title);
    const artist = text(entry.artist);
    if (title !== null && artist !== null) {
      out[key] = { title, artist, submittedAt: text(entry.submittedAt) ?? "" };
    }
  }
  return out;
}

function parseVisibleAnswers(
  value: Json | undefined,
): Record<string, BirrevisionVisibleAnswer[]> {
  const row = obj(value);
  if (!row) return {};
  const out: Record<string, BirrevisionVisibleAnswer[]> = {};
  for (const [key, item] of Object.entries(row)) {
    if (!Array.isArray(item)) continue;
    out[key] = item.flatMap((entry) => {
      const answer = obj(entry);
      if (!answer) return [];
      const userId = text(answer.userId);
      if (!userId) return [];
      return [
        {
          userId,
          displayName: text(answer.displayName) ?? "Giocatore",
          title: text(answer.title) ?? "",
          artist: text(answer.artist) ?? "",
          salsicce: num(answer.salsicce) ?? 0,
        },
      ];
    });
  }
  return out;
}

function parseEvents(value: Json | undefined): BirrevisionEvent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = obj(item);
    if (!row) return [];
    const kind = text(row.kind);
    if (!kind) return [];
    return [
      {
        kind,
        roundId: text(row.roundId),
        payload: plain(row.payload),
        createdAt: text(row.createdAt) ?? "",
      },
    ];
  });
}

function parseStandings(value: Json | undefined): BirrevisionStanding[] {
  const result = obj(value);
  const standings = result?.standings;
  if (!Array.isArray(standings)) return [];
  return standings.flatMap((item) => {
    const row = obj(item);
    if (!row) return [];
    const userId = text(row.userId);
    if (!userId) return [];
    return [
      {
        userId,
        displayName: text(row.displayName) ?? "Giocatore",
        salsicce: num(row.salsicce) ?? 0,
        answeredCount: num(row.answeredCount) ?? 0,
        position: num(row.position) ?? 0,
        isWinner: bool(row.isWinner),
      },
    ];
  });
}

function parseWinners(value: Json | undefined): string[] {
  const result = obj(value);
  const winners = result?.winners;
  if (!Array.isArray(winners)) return [];
  return winners.filter((item): item is string => typeof item === "string");
}

export function parseState(value: Json | undefined): BirrevisionState | null {
  const row = obj(value);
  const id = row ? text(row.id) : null;
  if (!row || !id) return null;

  const rules = obj(row.rules);
  const myReward = obj(row.myReward);
  const phase = text(row.phase);
  const players = Array.isArray(row.players)
    ? row.players.flatMap((item) => {
        const player = parsePlayer(item);
        return player ? [player] : [];
      })
    : [];
  const rounds = Array.isArray(row.rounds)
    ? row.rounds.flatMap((item) => {
        const round = parseRound(item);
        return round ? [round] : [];
      })
    : [];

  return {
    id,
    code: text(row.code) ?? "",
    title: text(row.title) ?? "Birrevision",
    phase: (phase as BirrevisionState["phase"]) ?? "lobby",
    hostId: text(row.hostId) ?? "",
    hostName: text(row.hostName) ?? "Giocatore",
    isHost: bool(row.isHost),
    categories: Array.isArray(row.categories)
      ? row.categories.filter((item): item is string => typeof item === "string")
      : [],
    roundsTotal: num(row.roundsTotal) ?? 10,
    minPlayers: num(row.minPlayers) ?? 1,
    heartbeatTimeoutSeconds: num(row.heartbeatTimeoutSeconds) ?? 30,
    answerSeconds: num(row.answerSeconds) ?? 30,
    leadSeconds: num(row.leadSeconds) ?? 8,
    conversionRate: num(row.conversionRate) ?? 100,
    rules: {
      titleBoth: num(rules?.titleBoth) ?? 100,
      titleOnly: num(rules?.titleOnly) ?? 50,
      artistOnly: num(rules?.artistOnly) ?? 50,
      wrong: num(rules?.wrong) ?? 0,
      speedBonusMax: num(rules?.speedBonusMax) ?? 50,
      speedWindowSeconds: num(rules?.speedWindowSeconds) ?? 20,
    },
    currentRoundId: text(row.currentRoundId),
    eventVersion: num(row.eventVersion) ?? 0,
    startedAt: text(row.startedAt),
    finishedAt: text(row.finishedAt),
    pausedAt: text(row.pausedAt),
    serverNow: text(row.serverNow) ?? new Date().toISOString(),
    players,
    rounds,
    reveals: parseReveals(row.reveals),
    myAnswers: parseMyAnswers(row.myAnswers),
    visibleAnswers: parseVisibleAnswers(row.visibleAnswers),
    events: parseEvents(row.events),
    standings: parseStandings(row.result),
    winners: parseWinners(row.result),
    result: obj(row.result) as Record<string, unknown> | null,
    myReward: myReward
      ? {
          eligibleSalsicce: num(myReward.eligibleSalsicce) ?? 0,
          conversionRate: num(myReward.conversionRate) ?? 100,
          birreAwarded: num(myReward.birreAwarded) ?? 0,
          salsicceRemainder: num(myReward.salsicceRemainder) ?? 0,
        }
      : null,
  };
}

export function parseCategories(value: Json | undefined): BirrevisionCategory[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = obj(item);
    if (!row) return [];
    const slug = text(row.slug);
    const label = text(row.label);
    return slug && label ? [{ slug, label }] : [];
  });
}

export function parseLeaderboard(value: Json | undefined): BirrevisionLeaderEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = obj(item);
    if (!row) return [];
    const userId = text(row.userId);
    return userId
      ? [
          {
            userId,
            displayName: text(row.displayName) ?? "Giocatore",
            salsicce: num(row.salsicce) ?? 0,
            games: num(row.games) ?? 0,
            birre: num(row.birre) ?? 0,
            position: num(row.position) ?? 0,
          },
        ]
      : [];
  });
}

export function parseCreated(value: Json | undefined): { gameId: string; code: string } | null {
  const row = obj(value);
  if (!row) return null;
  const gameId = text(row.gameId);
  const code = text(row.code);
  return gameId && code ? { gameId, code } : null;
}

export function ok(
  message: string,
  state?: BirrevisionState | null,
  createdGameId?: string,
): BirrevisionActionState {
  return { status: "saved", message, state: state ?? null, createdGameId };
}

export function fail(message: string): BirrevisionActionState {
  return { status: "error", message };
}
