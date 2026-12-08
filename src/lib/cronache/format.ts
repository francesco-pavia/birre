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
  const year = new Intl.DateTimeFormat("it-IT", {
    timeZone: GROUP_TIME_ZONE,
    year: "numeric",
  });

  const startYear = year.format(start);
  const endYear = year.format(end);
  const startLabel = startYear === endYear
    ? dayMonth.format(start)
    : `${dayMonth.format(start)} ${startYear}`;

  return `${startLabel} – ${dayMonth.format(end)} ${endYear}`;
}

/** Sequential newspaper issue number: the first published journal is N. 1. */
export function formatIssueNumber(issueNumber: number): string {
  return `N. ${issueNumber}`;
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
