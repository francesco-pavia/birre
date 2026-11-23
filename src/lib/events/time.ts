/** The group lives in Zurich, so wall-clock input and display use Europe/Zurich. */
export const GROUP_TIME_ZONE = "Europe/Zurich";

const WALL_CLOCK_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const zurichParts = new Intl.DateTimeFormat("en-US", {
  timeZone: GROUP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function zurichOffsetAt(date: Date): number {
  const values: Record<string, number> = {};

  for (const part of zurichParts.formatToParts(date)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }

  const asUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second,
  );

  return asUtc - date.getTime();
}

/**
 * Convert a `datetime-local` value (`YYYY-MM-DDTHH:mm`) interpreted in
 * Europe/Zurich into the UTC instant stored in `timestamptz`.
 *
 * The offset is applied twice so a value near a daylight-saving transition
 * lands on the offset in force at the resulting instant. A wall-clock time
 * skipped by the spring transition shifts forward; an ambiguous autumn time
 * resolves to the first occurrence. Invalid calendar dates return null.
 */
export function zurichWallClockToInstant(value: string): Date | null {
  const match = WALL_CLOCK_PATTERN.exec(value.trim());
  if (!match) return null;

  const [, year, month, day, hour, minute] = match.map(Number);
  if (hour > 23 || minute > 59) return null;

  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const asDate = new Date(wallClockAsUtc);

  // Reject overflow such as 31 February, which Date.UTC would roll forward.
  if (
    asDate.getUTCFullYear() !== year ||
    asDate.getUTCMonth() !== month - 1 ||
    asDate.getUTCDate() !== day
  ) {
    return null;
  }

  const firstOffset = zurichOffsetAt(asDate);
  const instant = new Date(wallClockAsUtc - firstOffset);
  const secondOffset = zurichOffsetAt(instant);

  return secondOffset === firstOffset ? instant : new Date(wallClockAsUtc - secondOffset);
}

/** Render a stored instant as a `datetime-local` value in Europe/Zurich. */
export function instantToZurichWallClock(value: string): string {
  const values: Record<string, string> = {};

  for (const part of zurichParts.formatToParts(new Date(value))) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}
