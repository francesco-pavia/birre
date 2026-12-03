import "server-only";

import { GROUP_TIME_ZONE } from "@/lib/events/time";
import { createAdminClient } from "@/lib/supabase/admin";

import type { JournalInput } from "./types";

/** Zurich UTC offset at a given instant, e.g. 60 or 120 minutes. */
function zurichOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    timeZoneName: "longOffset",
  }).formatToParts(at);
  const value = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT+01:00";
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(value);
  if (!match) return 60;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/** Monday 00:00 Zurich of the week that just ended, as YYYY-MM-DD. */
export function previousZurichWeekStart(now = new Date()): string {
  const current = currentZurichWeekStart(now);
  const date = new Date(`${current}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

/** Midnight at the start of a Zurich calendar date, as a UTC instant. */
export function zurichDayStartIso(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const noonUtc = Date.UTC(year, month - 1, day, 12);
  const offset = zurichOffsetMinutes(new Date(noonUtc));
  return new Date(noonUtc - offset * 60_000 - 12 * 60 * 60_000).toISOString();
}

/** Monday 00:00 Zurich of the current week, as YYYY-MM-DD. */
export function currentZurichWeekStart(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const monday = new Date(Date.UTC(year, month - 1, day));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

function nextDay(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

function throwOnError(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`[cronache] ${context}: ${error.message}`);
}

/**
 * Reads the closed week through the service-role client. Only names, bios and
 * aggregate outcomes leave this module: no emails, no auth ids, no full ledger,
 * no secret game roles, no hidden photo dates and no confession author ids.
 */
export async function loadJournalInput(weekStart: string): Promise<JournalInput> {
  const admin = createAdminClient();
  const startsAt = zurichDayStartIso(weekStart);
  const endsAt = zurichDayStartIso(nextDay(weekStart));

  const [membershipsResult, transactionsResult, activitiesResult, gamesResult, eventsResult, confessionsResult] =
    await Promise.all([
      admin.from("memberships").select("user_id").eq("status", "active"),
      admin
        .from("point_transactions")
        .select("user_id, amount, reason")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
      admin
        .from("daily_activities")
        .select("kind, title, status")
        .gte("opens_at", startsAt)
        .lt("opens_at", endsAt),
      admin
        .from("special_games")
        .select("kind, status")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
      admin
        .from("events")
        .select("title")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
      admin
        .from("confession_games")
        .select("text")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
    ]);

  for (const [result, name] of [
    [membershipsResult, "memberships"],
    [transactionsResult, "ledger"],
    [activitiesResult, "daily activities"],
    [gamesResult, "games"],
    [eventsResult, "events"],
    [confessionsResult, "confessions"],
  ] as const) {
    throwOnError(result.error, name);
  }

  const memberships = membershipsResult.data ?? [];
  const userIds = memberships.map((membership) => membership.user_id);
  const profilesResult = userIds.length
    ? await admin.from("profiles").select("id, display_name, bio").in("id", userIds)
    : { data: [], error: null };
  throwOnError(profilesResult.error, "profiles");

  const profiles = profilesResult.data ?? [];
  const names = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const members = profiles.map((profile) => ({
    displayName: profile.display_name,
    bio: profile.bio ? profile.bio.slice(0, 300) : null,
  }));

  const reasonTotals = new Map<string, { amount: number; count: number }>();
  const earnerTotals = new Map<string, number>();
  for (const transaction of transactionsResult.data ?? []) {
    const reason = reasonTotals.get(transaction.reason) ?? { amount: 0, count: 0 };
    reason.amount += transaction.amount;
    reason.count += 1;
    reasonTotals.set(transaction.reason, reason);

    const displayName = names.get(transaction.user_id) ?? "Membro";
    earnerTotals.set(displayName, (earnerTotals.get(displayName) ?? 0) + transaction.amount);
  }

  const birreByReason = [...reasonTotals.entries()]
    .map(([reason, value]) => ({ reason, amount: value.amount, count: value.count }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 20);
  const topEarners = [...earnerTotals.entries()]
    .map(([displayName, amount]) => ({ displayName, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);

  return {
    weekStart,
    weekEnd: nextDay(weekStart),
    members,
    birreByReason,
    topEarners,
    dailyActivities: (activitiesResult.data ?? []).slice(0, 20),
    games: (gamesResult.data ?? []).slice(0, 30),
    events: (eventsResult.data ?? []).slice(0, 20),
    confessions: (confessionsResult.data ?? [])
      .map((confession) => confession.text.slice(0, 500))
      .slice(0, 20),
  };
}
