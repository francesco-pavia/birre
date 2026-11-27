import type { ReactNode } from "react";

import { formatSeasonMonth } from "@/lib/events/format";
import { GROUP_TIME_ZONE } from "@/lib/events/time";

const monthNumberFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: GROUP_TIME_ZONE,
  month: "numeric",
});

function Motif({ children }: { children: ReactNode }) {
  return (
    <svg
      className="season-emblem-motif"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** One small, decorative illustration per month, all in the same insignia language. */
const MOTIFS: Record<number, ReactNode> = {
  // January — frost and snowflakes.
  0: (
    <Motif>
      <path d="M16 3v26M4.8 9.5l22.4 13M27.2 9.5 4.8 22.5" />
      <path d="m12.5 6 3.5 3 3.5-3M12.5 26l3.5-3 3.5 3M5.5 14l.5-3.5L9 12M26.5 14l-.5-3.5L23 12M5.5 18l.5 3.5L9 20M26.5 18l-.5 3.5L23 20" />
    </Motif>
  ),
  // February — warm heart ornament.
  1: (
    <Motif>
      <path
        d="M16 27C7 21 4 15 7.5 10.5c2.5-3.4 6-1.8 8.5 2.1 2.5-3.9 6-5.5 8.5-2.1C28 15 25 21 16 27Z"
        fill="var(--coral-pale)"
      />
      <path d="M11 12.5c1.5 0 2.6.9 3.2 2M21 12.5c-1.5 0-2.6.9-3.2 2" stroke="var(--gold-deep)" />
    </Motif>
  ),
  // March — fresh hops cone.
  2: (
    <Motif>
      <path d="M22 9c4-1 6-4 6-6" stroke="var(--gold-deep)" />
      <ellipse cx="16" cy="17" rx="7" ry="10" fill="var(--gold-pale)" />
      <path d="M10.5 13h11M9.5 18h13M11 23h10M16 8v18" strokeWidth={1.1} />
    </Motif>
  ),
  // April — spring blossom.
  3: (
    <Motif>
      <path
        d="M16 14c-2-5-6-6-8-4 0 3 3 5.5 8 4Zm0 0c2-5 6-6 8-4 0 3-3 5.5-8 4Zm0 3c-3 4-3 7-1 8 2-1 3-4 1-8Zm0 0c3 4 3 7 1 8-2-1-3-4-1-8Z"
        fill="var(--gold-pale)"
      />
      <circle cx="16" cy="16" r="2.6" fill="var(--gold)" stroke="none" />
    </Motif>
  ),
  // May — Maibaum with ribbons.
  4: (
    <Motif>
      <path d="M16 4v24M9 27h14" />
      <path d="M8 9c4.5 1.5 11.5 1.5 16 0M8 14c4.5 1.5 11.5 1.5 16 0" stroke="var(--coral)" />
      <path d="M16 4c-3 2-3 5 0 7 3-2 3-5 0-7Z" fill="var(--gold)" strokeWidth={1.2} />
      <path d="M11 22c2-2 8-2 10 0" stroke="var(--green)" />
    </Motif>
  ),
  // June — beer-garden sunshine.
  5: (
    <Motif>
      <circle cx="16" cy="16" r="6" fill="var(--gold-pale)" />
      <path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" />
    </Motif>
  ),
  // July — sunny sky and cool water.
  6: (
    <Motif>
      <circle cx="16" cy="12" r="5" fill="var(--gold-pale)" />
      <path
        d="M4 23c2.5-2 5 2 7.5 0s5-2 7.5 0 5 2 7.5 0M4 28c2.5-2 5 2 7.5 0s5-2 7.5 0 5 2 7.5 0"
        stroke="var(--blue)"
      />
    </Motif>
  ),
  // August — pretzel and Oktoberfest anticipation.
  7: (
    <Motif>
      <path
        d="M9.5 18.5C5.5 15 6.5 9 10.5 8c3-.7 4.7 1.8 5.5 4 .8-2.2 2.5-4.7 5.5-4 4 1 5 7 1 10.5-2.8 2.3-5.8.6-7-2.3-1.2 2.9-4.2 4.6-7 2.3Z"
        fill="var(--gold-pale)"
      />
      <circle cx="12" cy="13" r="1" fill="var(--gold-deep)" stroke="none" />
      <circle cx="20" cy="13" r="1" fill="var(--gold-deep)" stroke="none" />
      <circle cx="16" cy="20" r="1" fill="var(--gold-deep)" stroke="none" />
    </Motif>
  ),
  // September — Bavarian lozenges and a stein.
  8: (
    <Motif>
      <path
        d="M5 10l3-3 3 3-3 3ZM12 10l3-3 3 3-3 3ZM10 15l3-3 3 3-3 3Z"
        fill="var(--blue)"
        stroke="none"
        opacity=".75"
      />
      <path d="M14 19h8l-1 8h-6l-1-8Z" fill="var(--gold-pale)" />
      <path d="M22 21c3.5.5 3.5 4 0 4.5" />
    </Motif>
  ),
  // October — autumn leaf.
  9: (
    <Motif>
      <path
        d="M16 3c7 4 9 11 5 17-2.2 3.4-5.5 4.5-8.5 2.2C8.7 19.6 9 13 13 9l3-6Z"
        fill="var(--gold-pale)"
      />
      <path d="M16 7v17M11.5 13.5 16 17M21 12.5 16 17" strokeWidth={1.2} />
    </Motif>
  ),
  // November — hops, wheat and the cosy brewery.
  10: (
    <Motif>
      <path d="M13 25c-1-6-1-12 2-17" stroke="var(--gold-deep)" />
      <ellipse cx="11" cy="16" rx="5" ry="8" fill="var(--gold-pale)" />
      <path d="M7 12h8M6.5 16h9M8 20h6M11 9v14" strokeWidth={1} />
      <path
        d="M23 26V10M23 12c-2-1-3-3-3-4 2 0 3 1 3 3M23 12c2-1 3-3 3-4-2 0-3 1-3 3M23 18c-2-1-3-3-3-4 2 0 3 1 3 3M23 18c2-1 3-3 3-4-2 0-3 1-3 3"
        fill="var(--gold)"
        strokeWidth={1}
      />
    </Motif>
  ),
  // December — festive ornament and star.
  11: (
    <Motif>
      <path
        d="M16 3v3M16 6l2.8 7.2L26 15l-5.3 4.6L22 27l-6-3.4L10 27l1.3-7.4L6 15l7.2-1.8L16 6Z"
        fill="var(--gold-pale)"
      />
      <path d="M12 18c2.6 1.4 5.4 1.4 8 0" stroke="var(--gold-deep)" strokeWidth={1.2} />
    </Motif>
  ),
};

/** The month motif of a stored season (YYYY-MM-DD), shared with season badges. */
export function getSeasonMotif(seasonMonth: string) {
  const month = Number(seasonMonth.slice(5, 7)) - 1;
  return MOTIFS[month] ?? MOTIFS[10];
}

/** A reusable collectible brewery insignia for the current season month. */
export function SeasonEmblem({ now = new Date() }: { now?: Date }) {
  const monthIndex = Number(monthNumberFormatter.format(now)) - 1;
  const motif = MOTIFS[monthIndex] ?? MOTIFS[10];

  return (
    <span className="season-emblem" data-sfx="achievement">
      {motif}
      <span className="season-emblem-label">
        <span className="season-emblem-kicker">Stagione di</span>
        <span className="season-emblem-month">{formatSeasonMonth(now)}</span>
      </span>
    </span>
  );
}
