import type { ReactNode } from "react";

export type FormatMotifKind =
  | "frame"
  | "ballot"
  | "target"
  | "meme"
  | "flag"
  | "games"
  | "plus"
  | "stack"
  | "bet"
  | "wheel"
  | "impostor"
  | "secret_santa"
  | "intesa_vincente"
  | "confessionale"
  | "birropoly"
  | "birrevision"
  | "birre_up"
  | "head_to_head"
  | "within_team";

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
  bet: (
    <>
      <ellipse cx="12" cy="6" rx="6" ry="2.5" />
      <path d="M6 6v3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V6" />
      <path d="M6 9v3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V9" />
      <path d="M6 12v3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-3" />
    </>
  ),
  wheel: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" />
      <path
        d="M12 5L9.5 1.5h5z"
        style={{ fill: "var(--coral)", stroke: "var(--coral-deep)" }}
      />
    </>
  ),
  impostor: (
    <>
      <path d="M4 6.5c2.5-1.5 5-1.5 8 0 3-1.5 5.5-1.5 8 0v5c0 4-3.5 6.5-8 8-4.5-1.5-8-4-8-8z" />
      <ellipse cx="8.8" cy="11" rx="1.4" ry="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <ellipse cx="15.2" cy="11" rx="1.4" ry="0.9" style={{ fill: "currentColor", stroke: "none" }} />
      <path d="M10 16c1.3.8 2.7.8 4 0" />
    </>
  ),
  secret_santa: (
    <>
      <path d="M12 3l7 7v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-9z" />
      <circle cx="12" cy="7.5" r="1.2" />
      <path d="M12 11v8.5" style={{ stroke: "var(--coral-deep)" }} />
      <path
        d="M12 11c-2-2.5-4.5-2-4.5 0s3 1.5 4.5 0zM12 11c2-2.5 4.5-2 4.5 0s-3 1.5-4.5 0z"
        style={{ stroke: "var(--coral-deep)" }}
      />
    </>
  ),
  intesa_vincente: (
    <>
      <path d="M3 5h11a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H8l-4 3v-3H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      <path d="M7.2 8.8a2 2 0 1 1 3 1.8c-.8.5-1.2 1-1.2 1.8" />
      <circle cx="9" cy="14" r="0.6" style={{ fill: "currentColor", stroke: "none" }} />
      <path
        d="M10.5 13h8a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1l-3 2v-2h-4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z"
        style={{ stroke: "var(--gold-deep)" }}
      />
      <circle cx="13" cy="17" r="0.55" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="15.5" cy="17" r="0.55" style={{ fill: "currentColor", stroke: "none" }} />
      <circle cx="18" cy="17" r="0.55" style={{ fill: "currentColor", stroke: "none" }} />
    </>
  ),
  confessionale: (
    <>
      <circle
        cx="12"
        cy="10.8"
        r="8.8"
        style={{ fill: "var(--surface)", stroke: "var(--gold-deep)" }}
      />
      <path d="M7.9 7.5c.9-.9 2.2-1 3.3-.2M12.8 7.3c1.1-.8 2.4-.7 3.3.2" />
      <ellipse cx="9.2" cy="9.6" rx="0.95" ry="1.25" style={{ fill: "var(--ink)", stroke: "none" }} />
      <ellipse cx="14.8" cy="9.6" rx="0.95" ry="1.25" style={{ fill: "var(--ink)", stroke: "none" }} />
      <path
        d="M11.1 14.3l1.8 1.8M12.9 14.3l-1.8 1.8"
        style={{ stroke: "var(--gold-deep)", strokeWidth: 1.6 }}
      />
    </>
  ),
  birropoly: (
    <>
      <path
        d="M3 11 12 4l9 7"
        style={{ fill: "var(--coral-pale)", stroke: "var(--coral-deep)", strokeWidth: 1.6 }}
      />
      <rect
        x="5"
        y="10.5"
        width="14"
        height="9"
        rx="1.5"
        style={{ fill: "var(--gold-pale)", stroke: "var(--gold-deep)", strokeWidth: 1.6 }}
      />
      <rect
        x="10"
        y="14"
        width="4"
        height="5.5"
        rx="0.6"
        style={{ fill: "var(--green)", stroke: "var(--gold-deep)", strokeWidth: 1.2 }}
      />
      <circle cx="7.5" cy="14" r="1.1" style={{ fill: "var(--gold)", stroke: "none" }} />
      <circle cx="16.5" cy="14" r="1.1" style={{ fill: "var(--gold)", stroke: "none" }} />
    </>
  ),
  birrevision: (
    <>
      <path d="M4 5.5v9a2.5 2.5 0 0 0 2.5 2.5H9l3 3v-3h5.5a2.5 2.5 0 0 0 2.5-2.5v-9a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 5.5z" />
      <path d="M12 5.5v8.5" style={{ stroke: "var(--coral-deep)" }} />
      <path d="M12 7.5c-1.6-2-3.6-1.6-3.6 0s2.6 1.4 3.6 0zM12 7.5c1.6-2 3.6-1.6 3.6 0S14 8.9 12 7.5z" style={{ stroke: "var(--gold-deep)" }} />
      <circle cx="12" cy="11" r="1" style={{ fill: "currentColor", stroke: "none" }} />
    </>
  ),
  birre_up: (
    <>
      <rect
        x="3.5"
        y="18"
        width="9"
        height="2.6"
        rx="0.6"
        style={{ fill: "var(--line)", stroke: "var(--gold-deep)" }}
      />
      <rect
        x="11"
        y="13.5"
        width="9"
        height="2.6"
        rx="0.6"
        style={{ fill: "var(--gold-pale)", stroke: "var(--gold-deep)" }}
      />
      <rect
        x="4"
        y="9"
        width="9"
        height="2.6"
        rx="0.6"
        style={{ fill: "var(--coral-pale)", stroke: "var(--coral-deep)" }}
      />
      <path d="M8.5 17.8 14.8 14M14.5 13.3 8.8 9.4" style={{ strokeWidth: 1.1 }} />
      <rect
        x="10.2"
        y="2.8"
        width="5"
        height="6.2"
        rx="1"
        style={{ fill: "var(--gold-pale)", stroke: "var(--gold-deep)" }}
      />
      <path d="M15.2 4h1.6a1.5 1.5 0 0 1 0 3h-1.6" />
      <path
        d="M10.4 2.9c-.6-1.1.5-1.7 1.1-.7.5-1.1 1.9-.9 2.1.2.8-.7 1.7 0 1.3.7"
        style={{ fill: "var(--surface)" }}
      />
    </>
  ),
  head_to_head: (
    <>
      <path d="M3.5 4.5v15" />
      <path d="M5 5.5h5.5l-2 3.5 2 3.5H5z" style={{ fill: "var(--gold)", stroke: "var(--gold-deep)" }} />
      <path d="M20.5 4.5v15" />
      <path d="M19 5.5h-5.5l2 3.5-2 3.5H19z" style={{ fill: "var(--coral)", stroke: "var(--coral-deep)" }} />
    </>
  ),
  within_team: (
    <>
      <circle cx="6.5" cy="7" r="1.6" style={{ fill: "var(--green)", stroke: "none" }} />
      <path d="M3.5 15c0-2.2 1.3-3.5 3-3.5s3 1.3 3 3.5z" style={{ fill: "var(--green)", stroke: "none" }} />
      <circle cx="17.5" cy="7" r="1.6" style={{ fill: "var(--green)", stroke: "none" }} />
      <path d="M14.5 15c0-2.2 1.3-3.5 3-3.5s3 1.3 3 3.5z" style={{ fill: "var(--green)", stroke: "none" }} />
      <circle cx="12" cy="9.5" r="2.5" style={{ fill: "var(--green)", stroke: "none" }} />
      <path
        d="M7.5 19c0-3 2-4.8 4.5-4.8s4.5 1.8 4.5 4.8z"
        style={{ fill: "var(--green)", stroke: "none" }}
      />
    </>
  ),
};

export function FormatMotif({
  kind,
  variant = "play",
  className,
}: {
  kind: FormatMotifKind;
  variant?: "play" | "game";
  className?: string;
}) {
  const base = variant === "game" ? "game-motif" : "play-motif";
  return (
    <span className={`${base} motif-${kind}${className ? ` ${className}` : ""}`} aria-hidden="true">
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
