import type { RsvpStatus } from "@/lib/supabase/database.types";

import { GROUP_TIME_ZONE } from "./time";

const longDateFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const timeFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dayFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  day: "numeric",
});

const monthFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  month: "short",
});

const monthLongFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  month: "long",
});

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function longDate(value: Date): string {
  return capitalize(longDateFormatter.format(value));
}

function time(value: Date): string {
  return timeFormatter.format(value);
}

/** Day number and short month for the date stamp. */
export function eventDateStamp(value: string): { day: string; month: string } {
  const date = new Date(value);
  return {
    day: dayFormatter.format(date),
    month: monthFormatter.format(date).replace(".", "").toUpperCase(),
  };
}

/** Short Zurich time for compact calendar chips. */
export function formatEventTime(value: string): string {
  return time(new Date(value));
}

/** Today in the group timezone, shaped like the existing heading. */
export function formatToday(now: Date = new Date()): string {
  return longDate(now).toUpperCase();
}

/** Month name for the current season chip. */
export function formatSeasonMonth(now: Date = new Date()): string {
  return monthLongFormatter.format(now);
}

/** Short Italian "x minutes ago" label for recent activity. */
export function formatRelativeTime(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);

  if (minutes < 1) return "adesso";

  if (minutes < 60) {
    return `${minutes} ${minutes === 1 ? "minuto" : "minuti"} fa`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${hours === 1 ? "ora" : "ore"} fa`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days} ${days === 1 ? "giorno" : "giorni"} fa`;
  }

  return longDate(date);
}

/**
 * One line describing when an event happens. A single-day event with an end
 * shows a time range; a multi-day event shows both dates.
 */
export function formatEventSchedule(startsAt: string, endsAt: string | null): string {
  const start = new Date(startsAt);

  if (!endsAt) {
    return `${longDate(start)} · ${time(start)}`;
  }

  const end = new Date(endsAt);

  if (longDate(start) === longDate(end)) {
    return `${longDate(start)} · ${time(start)}–${time(end)}`;
  }

  return `${longDate(start)}, ${time(start)} → ${longDate(end)}, ${time(end)}`;
}

export type EventPhase = "upcoming" | "ongoing" | "past";

export const EVENT_PHASE_LABELS: Record<EventPhase, string> = {
  upcoming: "IN PROGRAMMA",
  ongoing: "IN CORSO",
  past: "CONCLUSO",
};

/**
 * Matches the database rule: an event ends at `ends_at`, or at `starts_at` when
 * no end is set, and RSVPs close at that same moment.
 */
export function eventPhase(
  startsAt: string,
  endsAt: string | null,
  now: Date = new Date(),
): EventPhase {
  const start = new Date(startsAt);
  if (start > now) return "upcoming";

  const end = endsAt ? new Date(endsAt) : start;
  return end > now ? "ongoing" : "past";
}

export const RSVP_LABELS: Record<RsvpStatus, string> = {
  going: "Ci sono",
  maybe: "Forse",
  cant_go: "Non ci sono",
};

export const RSVP_GROUPS: ReadonlyArray<{ status: RsvpStatus; label: string }> = [
  { status: "going", label: "Ci sono" },
  { status: "maybe", label: "Forse" },
  { status: "cant_go", label: "Non ci sono" },
];

const AVATAR_COLORS = ["gold", "coral", "blue", "green", "lavender"] as const;

/** Stable avatar colour so the same member looks the same on every screen. */
export function avatarColor(name: string): (typeof AVATAR_COLORS)[number] {
  let hash = 0;
  for (const character of name) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
