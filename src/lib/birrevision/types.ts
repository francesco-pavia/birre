export type BirrevisionPhase =
  | "lobby"
  | "playing"
  | "paused"
  | "finished"
  | "cancelled"
  | "voided";

export type BirrevisionRoundStatus =
  | "upcoming"
  | "scheduled"
  | "playing"
  | "revealed"
  | "voided";

export type BirrevisionPlayer = {
  userId: string;
  displayName: string;
  ready: boolean;
  salsicce: number;
  online: boolean;
  isHost: boolean;
  answeredCount: number;
};

export type BirrevisionRound = {
  id: string;
  roundNo: number;
  status: BirrevisionRoundStatus;
  startAt: string | null;
  revealAt: string | null;
  clipUrl: string | null;
  clipOffsetSeconds: number | null;
  clipDurationSeconds: number | null;
  answerSeconds: number;
};

export type BirrevisionEvent = {
  kind: string;
  roundId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type BirrevisionReveal = { title: string; artist: string };

export type BirrevisionAnswerView = {
  title: string;
  artist: string;
  submittedAt: string;
};

export type BirrevisionVisibleAnswer = {
  userId: string;
  displayName: string;
  title: string;
  artist: string;
  salsicce: number;
};

export type BirrevisionStanding = {
  userId: string;
  displayName: string;
  salsicce: number;
  answeredCount: number;
  position: number;
  isWinner: boolean;
};

export type BirrevisionLeaderEntry = {
  userId: string;
  displayName: string;
  salsicce: number;
  games: number;
  birre: number;
  position: number;
};

export type BirrevisionCategory = { slug: string; label: string };

export type BirrevisionOpenLobby = {
  id: string;
  title: string;
  hostName: string;
  players: number;
  roundsTotal: number;
  minPlayers: number;
  categories: string[];
  createdAt: string;
};

export type BirrevisionListItem = {
  id: string;
  code: string;
  title: string;
  phase: string;
  roundsTotal: number;
  hostId: string;
  createdAt: string;
};

export type BirrevisionRules = {
  titleBoth: number;
  titleOnly: number;
  artistOnly: number;
  wrong: number;
  speedBonusMax: number;
  speedWindowSeconds: number;
};

export type BirrevisionState = {
  id: string;
  code: string;
  title: string;
  phase: BirrevisionPhase;
  hostId: string;
  hostName: string;
  isHost: boolean;
  categories: string[];
  roundsTotal: number;
  minPlayers: number;
  heartbeatTimeoutSeconds: number;
  answerSeconds: number;
  leadSeconds: number;
  conversionRate: number;
  rules: BirrevisionRules;
  currentRoundId: string | null;
  eventVersion: number;
  startedAt: string | null;
  finishedAt: string | null;
  pausedAt: string | null;
  serverNow: string;
  players: BirrevisionPlayer[];
  rounds: BirrevisionRound[];
  reveals: Record<string, BirrevisionReveal>;
  myAnswers: Record<string, BirrevisionAnswerView>;
  visibleAnswers: Record<string, BirrevisionVisibleAnswer[]>;
  events: BirrevisionEvent[];
  standings: BirrevisionStanding[];
  winners: string[];
  result: Record<string, unknown> | null;
  myReward: {
    eligibleSalsicce: number;
    conversionRate: number;
    birreAwarded: number;
    salsicceRemainder: number;
  } | null;
};

export type BirrevisionActionState = {
  status: "idle" | "saved" | "error";
  message: string;
  state?: BirrevisionState | null;
  createdGameId?: string;
};

export const BIRREVISION_INITIAL_STATE: BirrevisionActionState = {
  status: "idle",
  message: "",
  state: null,
};
