import type { ReactNode } from "react";

export type FormatMotifKind =
  | "frame"
  | "ballot"
  | "target"
  | "meme"
  | "flag"
  | "games"
  | "plus"
  | "stack";

const GLYPHS: Record<FormatMotifKind, ReactNode> = {
  frame: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="15.5" cy="9" r="2" />
      <path d="M4 17l5-5 3.5 3.5L16 12l4.5 4.5" />
    </>
  ),
  ballot: (
    <>
      <path d="M9 10V6.5h6V10" />
      <rect x="5" y="10" width="14" height="9" rx="1.5" />
      <path d="M8.5 14.5l2.2 2.2 4.8-4.8" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1" style={{ fill: "currentColor", stroke: "none" }} />
      <path d="M4.5 19.5l5-5M9.5 14.5H7M9.5 14.5V17" />
    </>
  ),
  meme: (
    <>
      <path d="M4 6.5h16v10h-9l-4 3v-3H4z" />
      <path
        d="M12 9l1.1 2.3 2.5.3-1.8 1.8.5 2.5L12 14.6l-2.3 1.3.5-2.5-1.8-1.8 2.5-.3z"
        style={{ stroke: "var(--lavender)" }}
      />
    </>
  ),
  flag: (
    <>
      <path d="M7 3.5v17" />
      <path d="M8 4.5h5.2v8H8z" style={{ fill: "var(--gold)", stroke: "none" }} />
      <path
        d="M13.2 4.5h5.3l-2.7 4 2.7 4h-5.3z"
        style={{ fill: "var(--coral)", stroke: "none" }}
      />
      <path d="M8 4.5h10.5l-2.7 4 2.7 4H8z" />
    </>
  ),
  games: (
    <>
      <rect x="4" y="7" width="10" height="10" rx="2" />
      <circle cx="7" cy="10" r="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="11" cy="10" r="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="9" cy="12" r="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="7" cy="14" r="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="11" cy="14" r="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="18" cy="9.5" r="3.5" style={{ stroke: "var(--coral-deep)" }} />
      <circle cx="18" cy="9.5" r="1.6" style={{ stroke: "var(--coral-deep)" }} />
    </>
  ),
  plus: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  stack: (
    <>
      <rect x="5" y="4.5" width="14" height="4.5" rx="1.2" />
      <rect x="5" y="9.75" width="14" height="4.5" rx="1.2" />
      <rect x="5" y="15" width="14" height="4.5" rx="1.2" />
    </>
  ),
};

export function FormatMotif({ kind }: { kind: FormatMotifKind }) {
  return (
    <span className={`play-motif motif-${kind}`} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {GLYPHS[kind]}
      </svg>
    </span>
  );
}
