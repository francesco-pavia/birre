/** Italian month names and photo-date labels shared by the guess and submit forms. */
export const MONTH_NAMES = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
] as const;

/** The group was founded in 2026, so older years are never offered in the UI. */
export const PHOTO_YEAR_MIN = 2026;

export function photoYears(now: Date = new Date()): number[] {
  const current = Math.max(PHOTO_YEAR_MIN, now.getFullYear());
  const years: number[] = [];
  for (let year = current; year >= PHOTO_YEAR_MIN; year -= 1) years.push(year);
  return years;
}

/** Number of valid days in a month, used by the optional day selector. */
export function daysInMonth(month: number, year: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 31;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatPhotoDate(month: number, year: number): string {
  const name = MONTH_NAMES[month - 1];
  return name ? `${name} ${year}` : `${year}`;
}

/** Full date for the Bacheca, or the month/year label when the day is unknown. */
export function formatFullPhotoDate(
  day: number | null,
  month: number,
  year: number,
): string {
  const base = formatPhotoDate(month, year);
  return day !== null && day >= 1 && day <= daysInMonth(month, year)
    ? `${day} ${base}`
    : base;
}
