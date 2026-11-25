"use client";

import type { BeerPhase } from "@/lib/ui/use-beer-navigation";

const BUBBLES = [
  { cx: 70, cy: 204, r: 2.6, delay: "120ms", duration: "1500ms" },
  { cx: 88, cy: 212, r: 3.2, delay: "520ms", duration: "1750ms" },
  { cx: 108, cy: 198, r: 2.2, delay: "260ms", duration: "1350ms" },
  { cx: 126, cy: 210, r: 3, delay: "780ms", duration: "1600ms" },
  { cx: 78, cy: 188, r: 2, delay: "980ms", duration: "1250ms" },
  { cx: 118, cy: 190, r: 2.8, delay: "400ms", duration: "1900ms" },
] as const;

/**
 * Fixed, decorative overlay shown while the shell switches primary pages.
 * The SVG holds its final "full glass" state until the parent unmounts it.
 */
export function BeerTransition({ phase }: { phase: BeerPhase }) {
  if (phase === "idle") return null;

  return (
    <div
      className={`beer-overlay${phase === "leaving" ? " is-leaving" : ""}`}
      data-phase={phase}
      role="status"
      aria-live="polite"
      aria-label="Caricamento pagina"
    >
      <div className="beer-scene" aria-hidden="true">
        <svg className="beer-glass" viewBox="0 0 200 260" focusable="false">
          <defs>
            <linearGradient id="beer-liquid-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8d36c" />
              <stop offset="45%" stopColor="#d3971b" />
              <stop offset="100%" stopColor="#9a5d05" />
            </linearGradient>
            <linearGradient id="beer-foam-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffdf7" />
              <stop offset="100%" stopColor="#efe0c4" />
            </linearGradient>
            <clipPath id="beer-glass-clip">
              <path d="M52 34 L148 34 L135 212 Q134 219 126 219 L74 219 Q66 219 65 212 Z" />
            </clipPath>
          </defs>

          {/* Empty glass body: translucent so the pour reads as liquid inside it. */}
          <path
            d="M48 30 L152 30 L138 214 Q137 224 127 224 L73 224 Q63 224 62 214 Z"
            fill="rgba(255,255,255,.14)"
          />

          {/* The clip stays on the static parent so the rising liquid never spills outside. */}
          <g clipPath="url(#beer-glass-clip)">
            <g className="beer-liquid">
              <rect x="50" y="52" width="100" height="175" fill="url(#beer-liquid-gradient)" />
              <ellipse cx="100" cy="52" rx="49" ry="6" fill="#f8d36c" opacity=".85" />
              {BUBBLES.map((bubble) => (
                <circle
                  key={`${bubble.cx}-${bubble.cy}`}
                  className="beer-bubble"
                  cx={bubble.cx}
                  cy={bubble.cy}
                  r={bubble.r}
                  fill="#fff4d2"
                  style={{ animationDelay: bubble.delay, animationDuration: bubble.duration }}
                />
              ))}
            </g>
          </g>

          <g className="beer-foam">
            <path
              d="M52 57 C51 46 61 41 69 46 C75 37 85 37 91 46 C99 35 109 36 115 47 C123 40 133 42 137 51 C143 47 149 51 148 57 Z"
              fill="url(#beer-foam-gradient)"
            />
            <circle cx="68" cy="49" r="3" fill="#fffaf0" opacity=".7" />
            <circle cx="89" cy="44" r="2.4" fill="#fffaf0" opacity=".65" />
            <circle cx="111" cy="45" r="3.4" fill="#fffaf0" opacity=".6" />
            <circle cx="132" cy="50" r="2.5" fill="#fffaf0" opacity=".7" />
          </g>

          <g className="beer-foam-overflow">
            <ellipse cx="84" cy="30" rx="11" ry="7" fill="url(#beer-foam-gradient)" />
            <ellipse cx="117" cy="29" rx="8" ry="5.5" fill="url(#beer-foam-gradient)" />
          </g>

          {/* Glass rim, outline and reflections stay above the liquid. */}
          <path
            d="M48 30 L152 30 L138 214 Q137 224 127 224 L73 224 Q63 224 62 214 Z"
            fill="none"
            stroke="rgba(255,255,255,.85)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <ellipse
            cx="100"
            cy="30"
            rx="52"
            ry="9"
            fill="none"
            stroke="rgba(255,255,255,.9)"
            strokeWidth="3"
          />
          <path
            d="M65 50 L73 198"
            stroke="rgba(255,255,255,.5)"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M138 52 L132 152"
            stroke="rgba(255,255,255,.24)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
