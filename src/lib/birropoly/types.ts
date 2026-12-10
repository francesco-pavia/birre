export type BirropolyMode = "individual" | "teams";
export type BirropolyPhase =
  | "lobby"
  | "active"
  | "awaiting_purchase"
  | "auction"
  | "awaiting_team_vote"
  | "resolving_card"
  | "paused"
  | "finished"
  | "cancelled";
export type TeamName = "birre" | "salsicce";

export type BirropolySpace = {
  spaceIndex: number;
  kind:
    | "start"
    | "property"
    | "birrificio"
    | "servizio"
    | "serata"
    | "cassa"
    | "tax"
    | "jail"
    | "free_parking"
    | "go_to_jail";
  nameIt: string;
  groupId: string | null;
  price: number | null;
  baseRent: number | null;
  rents: number[];
  mortgageValue: number | null;
  taxAmount: number | null;
  cardDeck: string | null;
};

export type BirropolyGroup = {
  id: string;
  labelIt: string;
  color: string;
  buildingCost: number;
};

export type BirropolyCard = {
  id: string;
  deck: string;
  textIt: string;
  effect: { kind: string; amount?: number };
};

export type BirropolyPlayer = {
  userId: string;
  displayName: string;
  team: TeamName | null;
  position: number;
  balance: number;
  turnOrder: number;
  jailRolls: number;
  jailCards: number;
  bankrupt: boolean;
  online: boolean;
};

export type BirropolyProperty = {
  spaceIndex: number;
  ownerUserId: string | null;
  ownerTeam: TeamName | null;
  mortgaged: boolean;
  tavoli: number;
  birrificio: boolean;
};

export type BirropolyEvent = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type BirropolyStanding = {
  userId: string;
  displayName: string;
  team: TeamName | null;
  balance: number;
  properties: number;
  tavoli: number;
  birrifici: number;
  rentCollected: number;
  rentPaid: number;
  wealth: number;
  bankrupt: boolean;
};

export type BirropolyState = {
  id: string;
  title: string;
  gameStatus: string;
  phase: BirropolyPhase;
  mode: BirropolyMode;
  hostId: string;
  isHost: boolean;
  isCreator: boolean;
  turnUserId: string | null;
  isMyTurn: boolean;
  consecutiveDoubles: number;
  pendingSpace: number | null;
  pendingCardId: string | null;
  pendingVoteKind: string | null;
  pendingVoteRound: number;
  pendingVotePayload: Record<string, unknown>;
  pendingTradeId: string | null;
  rules: {
    conversionRate: number;
    turnSeconds: number;
    voteSeconds: number;
    startingCapital: number;
  };
  startedAt: string | null;
  finishedAt: string | null;
  winnerUserId: string | null;
  winnerTeam: TeamName | null;
  result: { standings?: BirropolyStanding[]; conversionRate?: number; mode?: BirropolyMode };
  viewer: {
    userId: string;
    team: TeamName | null;
    position: number;
    balance: number;
    jailRolls: number;
    jailCards: number;
    bankrupt: boolean;
    rentCollected: number;
    rentPaid: number;
  } | null;
  players: BirropolyPlayer[];
  teams: { team: TeamName; balance: number }[];
  lobbyTeams: { userId: string; team: TeamName }[];
  participants: { userId: string; displayName: string }[];
  invitations: { userId: string; displayName: string; status: string }[];
  properties: BirropolyProperty[];
  spaces: BirropolySpace[];
  groups: BirropolyGroup[];
  cards: BirropolyCard[];
  lastRoll: {
    userId: string;
    die1: number;
    die2: number;
    doubles: boolean;
    inJail: boolean;
  } | null;
  auction: {
    id: string;
    spaceIndex: number;
    status: string;
    currentBid: number;
    leaderUserId: string | null;
    leaderTeam: TeamName | null;
    endsAt: string;
  } | null;
  bids: { auctionId: string; userId: string; amount: number }[];
  trades: {
    id: string;
    fromUserId: string;
    toUserId: string;
    offer: Record<string, unknown>;
    request: Record<string, unknown>;
    status: string;
  }[];
  votes: { userId: string; approve: boolean }[];
  events: BirropolyEvent[];
  myReward: {
    eligibleSalsicce: number;
    conversionRate: number;
    birreAwarded: number;
    salsicceRemainder: number;
  } | null;
  myInvite: string | null;
};

export type BirropolyListItem = {
  id: string;
  title: string;
  status: string;
  phase: BirropolyPhase;
  mode: BirropolyMode;
  createdAt: string;
  players: number;
  isCreator: boolean;
  myInvite: string | null;
  isParticipant: boolean;
};

export type BirropolyLeaderEntry = {
  userId: string;
  displayName: string;
  birre: number;
  matches: number;
};

export type BirropolyActionState = {
  status: "idle" | "saved" | "error";
  message: string;
  state?: BirropolyState;
  createdGameId?: string;
};

export const BIRROPOLY_INITIAL_STATE: BirropolyActionState = {
  status: "idle",
  message: "",
};
