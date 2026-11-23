import "server-only";

import type { Json } from "@/lib/supabase/database.types";
import type { DailyActivityKind } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { signDailyPhotoUrl, sweepExpiredDailyPhotos } from "./photos";

export type DailyPollOption = {
  index: number;
  label: string;
  votes: number;
};

export type DailyActivityView = {
  id: string;
  date: string;
  kind: DailyActivityKind;
  title: string;
  status: "open" | "closed";
  opensAt: string;
  closesAt: string;
  eligible: number;
  totalVotes: number;
  myOption: number | null;
  myPoints: number;
  winner: number | null;
  options: DailyPollOption[];
  photoPath: string | null;
  photoUrl: string | null;
  myGuessMonth: number | null;
  myGuessYear: number | null;
  answerMonth: number | null;
  answerYear: number | null;
  correctCount: number | null;
};

function asRecord(value: Json): Record<string, Json | undefined> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function asNumber(value: Json | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function parseOptions(value: Json | undefined): DailyPollOption[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];

    const index = asNumber(entry.index ?? null);
    const label = asString(entry.label ?? null);
    if (index === null || label === null) return [];

    return [{ index, label, votes: asNumber(entry.votes ?? null) ?? 0 }];
  });
}

function toActivityView(value: Json | null): DailyActivityView | null {
  const record = asRecord(value);
  if (!record) return null;

  const id = asString(record.id ?? null);
  const title = asString(record.title ?? null);
  const kind = asString(record.kind ?? null);
  const status = asString(record.status ?? null);
  const opensAt = asString(record.opensAt ?? null);
  const closesAt = asString(record.closesAt ?? null);
  const date = asString(record.date ?? null);

  if (
    !id ||
    !title ||
    !date ||
    !opensAt ||
    !closesAt ||
    (kind !== "photo" && kind !== "poll" && kind !== "custom") ||
    (status !== "open" && status !== "closed")
  ) {
    return null;
  }

  return {
    id,
    date,
    kind,
    title,
    status,
    opensAt,
    closesAt,
    eligible: asNumber(record.eligible ?? null) ?? 0,
    totalVotes: asNumber(record.totalVotes ?? null) ?? 0,
    myOption: asNumber(record.myOption ?? null),
    myPoints: asNumber(record.myPoints ?? null) ?? 0,
    winner: asNumber(record.winner ?? null),
    options: parseOptions(record.options ?? null),
    photoPath: asString(record.photoPath ?? null),
    photoUrl: null,
    myGuessMonth: asNumber(record.myGuessMonth ?? null),
    myGuessYear: asNumber(record.myGuessYear ?? null),
    answerMonth: asNumber(record.answerMonth ?? null),
    answerYear: asNumber(record.answerYear ?? null),
    correctCount: asNumber(record.correctCount ?? null),
  };
}

/**
 * Today's shared activity in the group timezone. The database closes expired
 * activities and draws a new one on demand, so this is safe to call on every
 * page load. Expired photo images are cleaned up here too, lazily, so no
 * scheduler is required for the 30-day retention rule.
 */
export async function getDailyActivity(): Promise<DailyActivityView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_daily_activity", {
    p_date: null,
  });

  if (error) throw new Error(error.message);

  const activity = toActivityView(data);
  if (!activity) return null;

  try {
    await sweepExpiredDailyPhotos(supabase);
  } catch (cleanupError) {
    // Retention cleanup must never break the page; it retries on the next load.
    console.error("[daily] photo retention sweep failed", {
      message: cleanupError instanceof Error ? cleanupError.message : "unknown",
    });
  }

  if (activity.photoPath) {
    activity.photoUrl = await signDailyPhotoUrl(activity.photoPath);
  }

  return activity;
}
