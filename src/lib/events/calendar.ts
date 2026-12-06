import type { EventListItem } from "./data";
import { GROUP_TIME_ZONE } from "./time";

/** A calendar month in the group timezone, with `month` numbered 1–12. */
export type MonthRef = { year: number; month: number };

export type CalendarDay = {
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
};

export type CalendarWeek = CalendarDay[];

export type CalendarMonth = {
  ref: MonthRef;
  label: string;
  weeks: CalendarWeek[];
  prev: MonthRef;
  next: MonthRef;
};

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_DAYS = 62;

const zurichParts = new Intl.DateTimeFormat("en-US", {
  timeZone: GROUP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const monthLabelFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

const dayLabelFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function readParts(formatter: Intl.DateTimeFormat, value: Date): Record<string, string> {
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(value)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return parts;
}

function keyFromUtcDate(value: Date): string {
  const year = String(value.getUTCFullYear()).padStart(4, "0");
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

/** The Zurich calendar date of an instant, shaped as `YYYY-MM-DD`. */
export function zurichDateKey(value: string | Date): string {
  const parts = readParts(zurichParts, typeof value === "string" ? new Date(value) : value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isDateKey(value: string): boolean {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseMonthKey(value: string): MonthRef | null {
  const match = MONTH_KEY_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return { year, month };
}

export function monthKey(ref: MonthRef): string {
  return `${ref.year}-${String(ref.month).padStart(2, "0")}`;
}

export function monthFromKey(key: string): MonthRef {
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function shiftMonth(ref: MonthRef, delta: number): MonthRef {
  const date = new Date(Date.UTC(ref.year, ref.month - 1 + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

/** The requested month, falling back to today or to a valid `day` parameter. */
export function resolveMonth(
  params: { month?: string | string[]; day?: string | string[] },
  todayKey: string,
): MonthRef {
  const monthParam = firstValue(params.month);
  const parsed = monthParam ? parseMonthKey(monthParam) : null;
  if (parsed) return parsed;

  const dayParam = firstValue(params.day);
  if (dayParam && isDateKey(dayParam)) return monthFromKey(dayParam);

  return monthFromKey(todayKey);
}

/** A selected day is only honoured when it belongs to the displayed month. */
export function resolveDay(
  params: { day?: string | string[] },
  month: MonthRef,
): string | null {
  const dayParam = firstValue(params.day);
  if (!dayParam || !isDateKey(dayParam)) return null;
  return dayParam.slice(0, 7) === monthKey(month) ? dayParam : null;
}

/** Monday-first grid, padded to whole weeks, using Zurich calendar dates. */
export function buildCalendarMonth(ref: MonthRef, todayKey: string): CalendarMonth {
  const firstWeekday = (new Date(Date.UTC(ref.year, ref.month - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(ref.year, ref.month, 0)).getUTCDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const firstCell = new Date(Date.UTC(ref.year, ref.month - 1, 1 - firstWeekday));

  const weeks: CalendarWeek[] = [];
  for (let index = 0; index < cellCount; index += 7) {
    const week: CalendarWeek = [];
    for (let column = 0; column < 7; column += 1) {
      const date = new Date(firstCell.getTime() + (index + column) * DAY_MS);
      const key = keyFromUtcDate(date);
      week.push({
        key,
        day: date.getUTCDate(),
        inMonth: date.getUTCFullYear() === ref.year && date.getUTCMonth() === ref.month - 1,
        isToday: key === todayKey,
      });
    }
    weeks.push(week);
  }

  return {
    ref,
    label: capitalize(monthLabelFormatter.format(new Date(Date.UTC(ref.year, ref.month - 1, 1)))),
    weeks,
    prev: shiftMonth(ref, -1),
    next: shiftMonth(ref, 1),
  };
}

/**
 * Every visible event on every date it covers. No cap is applied here; the
 * component decides how much of a day to show before offering the day panel.
 */
export function eventsByCalendarDay(events: EventListItem[]): Map<string, EventListItem[]> {
  const byDay = new Map<string, EventListItem[]>();

  for (const event of events) {
    const startKey = zurichDateKey(event.startsAt);
    const endKey = event.endsAt ? zurichDateKey(event.endsAt) : startKey;
    const cursor = dateFromKey(startKey);
    const last = dateFromKey(endKey);
    let span = 0;

    while (cursor.getTime() <= last.getTime() && span < MAX_SPAN_DAYS) {
      const key = keyFromUtcDate(cursor);
      const dayEvents = byDay.get(key) ?? [];
      dayEvents.push(event);
      byDay.set(key, dayEvents);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      span += 1;
    }
  }

  for (const [key, dayEvents] of byDay) {
    dayEvents.sort((a, b) => {
      const aContinues = zurichDateKey(a.startsAt) !== key;
      const bContinues = zurichDateKey(b.startsAt) !== key;
      if (aContinues !== bContinues) return aContinues ? 1 : -1;
      return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    });
  }

  return byDay;
}

export function formatDayLabel(key: string): string {
  return capitalize(dayLabelFormatter.format(dateFromKey(key)));
}
