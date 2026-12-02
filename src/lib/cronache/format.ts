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
