/**
 * Organizer accents. The palette lives in the root CSS tokens so colours stay
 * in one place; each active organizer gets a different slot by stable userId
 * order, which guarantees distinct accents for the founding group.
 */
const ACCENT_VARS = Array.from({ length: 12 }, (_, index) => `var(--member-${index + 1})`);

export type MemberAccents = Record<string, string>;

export function buildMemberAccents(organizerIds: string[]): MemberAccents {
  const accents: MemberAccents = {};
  const unique = [...new Set(organizerIds)].sort();

  unique.forEach((id, index) => {
    accents[id] = ACCENT_VARS[index % ACCENT_VARS.length];
  });

  return accents;
}
