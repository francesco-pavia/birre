import type { Json } from "@/lib/supabase/database.types";

import type {
  BirropolyActionState,
  BirropolyCard,
  BirropolyEvent,
  BirropolyListItem,
  BirropolyPlayer,
  BirropolyProperty,
  BirropolySpace,
  BirropolyState,
  BirropolyStanding,
  TeamName,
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

function numbers(value: Json | undefined): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is number => typeof item === "number" && Number.isFinite(item));
}

function team(value: Json | undefined): TeamName | null {
  return value === "birre" || value === "salsicce" ? value : null;
}

function plain(value: Json | undefined): Record<string, unknown> {
  const parsed = obj(value);
  return parsed ? (parsed as Record<string, unknown>) : {};
}

function parseSpace(value: Json): BirropolySpace | null {
  const row = obj(value);
  if (!row) return null;
  const spaceIndex = num(row.spaceIndex);
  const nameIt = text(row.nameIt);
  const kind = text(row.kind);
  if (spaceIndex === null || !nameIt || !kind) return null;
  return {
    spaceIndex,
    kind: kind as BirropolySpace["kind"],
    nameIt,
    groupId: text(row.groupId),
    price: num(row.price),
    baseRent: num(row.baseRent),
    rents: numbers(row.rents),
    mortgageValue: num(row.mortgageValue),
    taxAmount: num(row.taxAmount),
    cardDeck: text(row.cardDeck),
  };
}

function parsePlayer(value: Json): BirropolyPlayer | null {
  const row = obj(value);
  if (!row) return null;
  const userId = text(row.userId);
  if (!userId) return null;
  return {
    userId,
    displayName: text(row.displayName) ?? "Membro",
    team: team(row.team),
    position: num(row.position) ?? 0,
    balance: num(row.balance) ?? 0,
    turnOrder: num(row.turnOrder) ?? 0,
    jailRolls: num(row.jailRolls) ?? 0,
    jailCards: num(row.jailCards) ?? 0,
    bankrupt: bool(row.bankrupt),
    online: bool(row.online),
  };
}

function parseProperty(value: Json): BirropolyProperty | null {
  const row = obj(value);
  if (!row) return null;
  const spaceIndex = num(row.spaceIndex);
  if (spaceIndex === null) return null;
  return {
    spaceIndex,
    ownerUserId: text(row.ownerUserId),
    ownerTeam: team(row.ownerTeam),
    mortgaged: bool(row.mortgaged),
    tavoli: num(row.tavoli) ?? 0,
    birrificio: bool(row.birrificio),
  };
}

function parseEvent(value: Json): BirropolyEvent | null {
  const row = obj(value);
  if (!row) return null;
  const id = text(row.id);
  const kind = text(row.kind);
  const createdAt = text(row.createdAt);
  if (!id || !kind || !createdAt) return null;
  return { id, kind, payload: plain(row.payload), createdAt };
}

function parseStanding(value: Json): BirropolyStanding | null {
  const row = obj(value);
  if (!row) return null;
  const userId = text(row.userId);
  if (!userId) return null;
  return {
    userId,
    displayName: text(row.displayName) ?? "Membro",
    team: team(row.team),
    balance: num(row.balance) ?? 0,
    properties: num(row.properties) ?? 0,
    tavoli: num(row.tavoli) ?? 0,
    birrifici: num(row.birrifici) ?? 0,
    rentCollected: num(row.rentCollected) ?? 0,
    rentPaid: num(row.rentPaid) ?? 0,
    wealth: num(row.wealth) ?? 0,
    bankrupt: bool(row.bankrupt),
  };
}

const PHASES: BirropolyState["phase"][] = [
  "lobby",
  "active",
  "awaiting_purchase",
  "auction",
  "awaiting_team_vote",
  "resolving_card",
  "paused",
  "finished",
  "cancelled",
];

export function parseState(value: Json | null | undefined): BirropolyState | null {
  const row = obj(value ?? undefined);
  if (!row) return null;
  const id = text(row.id);
  const mode = text(row.mode);
  const phase = text(row.phase);
  if (!id || (mode !== "individual" && mode !== "teams") || !phase || !PHASES.includes(phase as BirropolyState["phase"])) {
    return null;
  }

  const rules = obj(row.rules);
  const viewer = obj(row.viewer);
  const lastRoll = obj(row.lastRoll);
  const auction = obj(row.auction);
  const myReward = obj(row.myReward);
  const result = obj(row.result);

  return {
    id,
    title: text(row.title) ?? "Birropoly",
    gameStatus: text(row.gameStatus) ?? "inviting",
    phase: phase as BirropolyState["phase"],
    mode: mode as BirropolyState["mode"],
    hostId: text(row.hostId) ?? "",
    isHost: bool(row.isHost),
    isCreator: bool(row.isCreator),
    turnUserId: text(row.turnUserId),
    isMyTurn: bool(row.isMyTurn),
    consecutiveDoubles: num(row.consecutiveDoubles) ?? 0,
    pendingSpace: num(row.pendingSpace),
    pendingCardId: text(row.pendingCardId),
    pendingVoteKind: text(row.pendingVoteKind),
    pendingVoteRound: num(row.pendingVoteRound) ?? 0,
    pendingVotePayload: plain(row.pendingVotePayload),
    pendingTradeId: text(row.pendingTradeId),
    rules: {
      conversionRate: num(rules?.conversionRate) ?? 100,
      turnSeconds: num(rules?.turnSeconds) ?? 90,
      voteSeconds: num(rules?.voteSeconds) ?? 30,
      startingCapital: num(rules?.startingCapital) ?? 1500,
    },
    startedAt: text(row.startedAt),
    finishedAt: text(row.finishedAt),
    winnerUserId: text(row.winnerUserId),
    winnerTeam: team(row.winnerTeam),
    result: {
      standings: Array.isArray(result?.standings)
        ? result.standings.flatMap((item) => {
            const standing = parseStanding(item);
            return standing ? [standing] : [];
          })
        : [],
      conversionRate: num(result?.conversionRate) ?? 100,
      mode: result?.mode === "teams" ? "teams" : "individual",
    },
    viewer: viewer?.userId
      ? {
          userId: text(viewer.userId) ?? "",
          team: team(viewer.team),
          position: num(viewer.position) ?? 0,
          balance: num(viewer.balance) ?? 0,
          jailRolls: num(viewer.jailRolls) ?? 0,
          jailCards: num(viewer.jailCards) ?? 0,
          bankrupt: bool(viewer.bankrupt),
          rentCollected: num(viewer.rentCollected) ?? 0,
          rentPaid: num(viewer.rentPaid) ?? 0,
        }
      : null,
    players: Array.isArray(row.players)
      ? row.players.flatMap((item) => {
          const player = parsePlayer(item);
          return player ? [player] : [];
        })
      : [],
    teams: Array.isArray(row.teams)
      ? row.teams.flatMap((item) => {
          const entry = obj(item);
          const name = team(entry?.team);
          if (!entry || !name) return [];
          return [{ team: name, balance: num(entry.balance) ?? 0 }];
        })
      : [],
    lobbyTeams: Array.isArray(row.lobbyTeams)
      ? row.lobbyTeams.flatMap((item) => {
          const entry = obj(item);
          const userId = text(entry?.userId);
          const name = team(entry?.team);
          if (!entry || !userId || !name) return [];
          return [{ userId, team: name }];
        })
      : [],
    participants: Array.isArray(row.participants)
      ? row.participants.flatMap((item) => {
          const entry = obj(item);
          const userId = text(entry?.userId);
          if (!entry || !userId) return [];
          return [{ userId, displayName: text(entry.displayName) ?? "Membro" }];
        })
      : [],
    invitations: Array.isArray(row.invitations)
      ? row.invitations.flatMap((item) => {
          const entry = obj(item);
          const userId = text(entry?.userId);
          if (!entry || !userId) return [];
          return [
            {
              userId,
              displayName: text(entry.displayName) ?? "Membro",
              status: text(entry.status) ?? "pending",
            },
          ];
        })
      : [],
    properties: Array.isArray(row.properties)
      ? row.properties.flatMap((item) => {
          const property = parseProperty(item);
          return property ? [property] : [];
        })
      : [],
    spaces: Array.isArray(row.spaces)
      ? row.spaces.flatMap((item) => {
          const space = parseSpace(item);
          return space ? [space] : [];
        })
      : [],
    groups: Array.isArray(row.groups)
      ? row.groups.flatMap((item) => {
          const entry = obj(item);
          const id = text(entry?.id);
          if (!entry || !id) return [];
          return [
            {
              id,
              labelIt: text(entry.labelIt) ?? id,
              color: text(entry.color) ?? "#6b4a2f",
              buildingCost: num(entry.buildingCost) ?? 50,
            },
          ];
        })
      : [],
    cards: Array.isArray(row.cards)
      ? row.cards.flatMap((item): BirropolyCard[] => {
          const entry = obj(item);
          const id = text(entry?.id);
          const effect = obj(entry?.effect);
          if (!entry || !id || !effect) return [];
          return [
            {
              id,
              deck: text(entry.deck) ?? "",
              textIt: text(entry.textIt) ?? "",
              effect: {
                kind: text(effect.kind) ?? "",
                amount: num(effect.amount) ?? undefined,
              },
            },
          ];
        })
      : [],
    lastRoll: lastRoll?.userId
      ? {
          userId: text(lastRoll.userId) ?? "",
          die1: num(lastRoll.die1) ?? 1,
          die2: num(lastRoll.die2) ?? 1,
          doubles: bool(lastRoll.doubles),
          inJail: bool(lastRoll.inJail),
        }
      : null,
    auction: auction?.id
      ? {
          id: text(auction.id) ?? "",
          spaceIndex: num(auction.spaceIndex) ?? 0,
          status: text(auction.status) ?? "open",
          currentBid: num(auction.currentBid) ?? 0,
          leaderUserId: text(auction.leaderUserId),
          leaderTeam: team(auction.leaderTeam),
          endsAt: text(auction.endsAt) ?? new Date().toISOString(),
        }
      : null,
    bids: Array.isArray(row.bids)
      ? row.bids.flatMap((item) => {
          const entry = obj(item);
          const auctionId = text(entry?.auctionId);
          const userId = text(entry?.userId);
          if (!entry || !auctionId || !userId) return [];
          return [{ auctionId, userId, amount: num(entry.amount) ?? 0 }];
        })
      : [],
    trades: Array.isArray(row.trades)
      ? row.trades.flatMap((item) => {
          const entry = obj(item);
          const id = text(entry?.id);
          const from = text(entry?.fromUserId);
          const to = text(entry?.toUserId);
          if (!entry || !id || !from || !to) return [];
          return [
            {
              id,
              fromUserId: from,
              toUserId: to,
              offer: plain(entry.offer),
              request: plain(entry.request),
              status: text(entry.status) ?? "pending",
            },
          ];
        })
      : [],
    votes: Array.isArray(row.votes)
      ? row.votes.flatMap((item) => {
          const entry = obj(item);
          const userId = text(entry?.userId);
          if (!entry || !userId) return [];
          return [{ userId, approve: bool(entry.approve) }];
        })
      : [],
    events: Array.isArray(row.events)
      ? row.events.flatMap((item) => {
          const event = parseEvent(item);
          return event ? [event] : [];
        })
      : [],
    myReward:
      myReward && Object.keys(myReward).length > 0
        ? {
            eligibleSalsicce: num(myReward.eligibleSalsicce) ?? 0,
            conversionRate: num(myReward.conversionRate) ?? 100,
            birreAwarded: num(myReward.birreAwarded) ?? 0,
            salsicceRemainder: num(myReward.salsicceRemainder) ?? 0,
          }
        : null,
    myInvite: text(row.myInvite),
  };
}

export function parseList(value: Json | null | undefined): BirropolyListItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = obj(item);
    const id = text(row?.id);
    const phase = text(row?.phase);
    const mode = text(row?.mode);
    if (!row || !id || !phase || !PHASES.includes(phase as BirropolyState["phase"])) return [];
    return [
      {
        id,
        title: text(row.title) ?? "Birropoly",
        status: text(row.status) ?? "inviting",
        phase: phase as BirropolyState["phase"],
        mode: mode === "teams" ? ("teams" as const) : ("individual" as const),
        createdAt: text(row.createdAt) ?? new Date().toISOString(),
        players: num(row.players) ?? 0,
        isCreator: bool(row.isCreator),
        myInvite: text(row.myInvite),
        isParticipant: bool(row.isParticipant),
      },
    ];
  });
}

export function ok(message: string, state?: BirropolyState | null): BirropolyActionState {
  return { status: "saved", message, state: state ?? undefined };
}

export function fail(message: string): BirropolyActionState {
  return { status: "error", message };
}
