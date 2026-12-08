import type { CronacheGenerator, CronacheStatus } from "@/lib/supabase/database.types";

export type { CronacheGenerator, CronacheStatus };

export type CronacheEntry = {
  weekStart: string;
  status: CronacheStatus;
  generator: CronacheGenerator;
  content: string;
  model: string | null;
  promptVersion: string;
  generatedAt: string;
  publishedAt: string | null;
};

/** Aggregated payload used to prompt a journal generator. */
export type JournalInput = {
  weekStart: string;
  weekEnd: string;
  weekEndInclusive: string;
  weekLabel: string;
  previousJournal: { weekStart: string; content: string } | null;
  members: Array<{
    displayName: string;
    bio: string | null;
    role: string;
    team: string | null;
    monthlyBirre: number;
    monthlyPosition: number;
    currentStreak: number;
    bestStreak: number;
  }>;
  birreByReason: Array<{ reason: string; amount: number; count: number }>;
  topEarners: Array<{ displayName: string; amount: number }>;
  ledgerNotes: Array<{
    displayName: string;
    amount: number;
    reason: string;
    note: string | null;
    createdBy: string | null;
    createdAt: string;
  }>;
  dailyActivities: Array<{
    activityDate: string;
    kind: string;
    title: string;
    status: string;
    eligibleMemberCount: number;
    options: string[] | null;
    participations: Array<{ displayName: string; option: string | null }>;
  }>;
  teamWeek: {
    status: string;
    birreScore: number;
    salsicceScore: number;
    winner: string | null;
    assignments: Array<{ displayName: string; team: string }>;
  } | null;
  games: Array<{
    kind: string;
    title: string;
    status: string;
    creator: string;
    prize: number | null;
    options: string[] | null;
    winningOption: string | null;
    refunded: boolean;
    impostor: string | null;
    participants: string[];
    bets: Array<{ displayName: string; option: string | null; stake: number }>;
    votes: Array<{ voter: string; target: string }>;
    santaAssignments: Array<{ giver: string; recipient: string }>;
    santaGuesses: Array<{ guesser: string; target: string }>;
    intesaRounds: Array<{
      guesser: string;
      word: string;
      outcome: string | null;
      points: number;
    }>;
    ledgerEvents: Array<{ displayName: string; kind: string }>;
  }>;
  events: Array<{
    title: string;
    description: string | null;
    location: string | null;
    startsAt: string;
    endsAt: string | null;
    organizer: string;
    responses: Array<{ displayName: string; status: string }>;
  }>;
  confessions: Array<{
    text: string;
    author: string;
    status: string;
    guesses: Array<{ guesser: string; target: string; isCorrect: boolean }>;
  }>;
};

export type GeneratedJournal = {
  content: string;
  model: string | null;
  generator: CronacheGenerator;
  promptVersion: string;
};

export type CronacheActionState = {
  status: "idle" | "success" | "error";
  message: string;
};
