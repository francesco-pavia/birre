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

/** The database accepts 1900–2100; the forms offer every plausible year. */
export const PHOTO_YEAR_MIN = 1900;

export function photoYears(now: Date = new Date()): number[] {
  const current = now.getFullYear();
  const years: number[] = [];
  for (let year = current; year >= PHOTO_YEAR_MIN; year -= 1) years.push(year);
  return years;
}

export function formatPhotoDate(month: number, year: number): string {
  const name = MONTH_NAMES[month - 1];
  return name ? `${name} ${year}` : `${year}`;
}
