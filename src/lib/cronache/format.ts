import { GROUP_TIME_ZONE } from "@/lib/events/time";

/** Human label for a Cronache week, e.g. "30 novembre – 6 dicembre 2026". */
export function formatCronacheWeek(weekStart: string): string {
  const start = new Date(`${weekStart}T12:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);

  const dayMonth = new Intl.DateTimeFormat("it-IT", {
    timeZone: GROUP_TIME_ZONE,
    day: "numeric",
    month: "long",
  });
  const monthYear = new Intl.DateTimeFormat("it-IT", {
    timeZone: GROUP_TIME_ZONE,
    month: "long",
    year: "numeric",
  });

  return `${dayMonth.format(start)} – ${monthYear.format(end)}`;
}

/** Newspaper-style issue number derived from the ISO week of the journal week. */
export function formatIssueNumber(weekStart: string): string {
  const [year, month, day] = weekStart.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNumber = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNumber + 3);

  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const firstDayNumber = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNumber + 3);

  const week =
    1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
  return `Anno ${date.getUTCFullYear()} · N. ${week}`;
}

/** Timestamp line for the newspaper imprint. */
export function formatCronacheTimestamp(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: GROUP_TIME_ZONE,
  }).format(new Date(value));
}
