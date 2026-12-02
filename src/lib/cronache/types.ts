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

/** Aggregated, privacy-scoped payload used to prompt a journal generator. */
export type JournalInput = {
  weekStart: string;
  weekEnd: string;
  members: Array<{ displayName: string; bio: string | null }>;
  birreByReason: Array<{ reason: string; amount: number; count: number }>;
  topEarners: Array<{ displayName: string; amount: number }>;
  dailyActivities: Array<{ kind: string; title: string; status: string }>;
  games: Array<{ kind: string; status: string }>;
  events: Array<{ title: string }>;
  confessions: string[];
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
