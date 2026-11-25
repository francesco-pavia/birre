"use client";

import type { BeerPhase } from "@/lib/ui/use-beer-navigation";

const BUBBLES = [
  { cx: 64, cy: 206, r: 2.8, delay: "120ms", duration: "1500ms" },
  { cx: 84, cy: 214, r: 3.2, delay: "520ms", duration: "1750ms" },
  { cx: 104, cy: 200, r: 2.2, delay: "260ms", duration: "1350ms" },
  { cx: 124, cy: 212, r: 3, delay: "780ms", duration: "1600ms" },
  { cx: 72, cy: 190, r: 2, delay: "980ms", duration: "1250ms" },
  { cx: 114, cy: 192, r: 2.8, delay: "400ms", duration: "1900ms" },
] as const;

/**
 * Fixed, decorative overlay shown while the shell switches primary pages.
 * The SVG holds its final "full mug" state until the parent unmounts it.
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
        <svg className="beer-glass" viewBox="0 0 220 260" focusable="false">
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
              <path d="M48 49 L152 49 L148 211 Q147 219 139 219 L61 219 Q53 219 52 211 Z" />
            </clipPath>
          </defs>

          {/* Mug handle sits behind the body so the glass wall stays in front. */}
          <path
            d="M156 76 C190 76 200 94 200 122 C200 152 190 172 156 172"
            fill="none"
            stroke="rgba(255,255,255,.72)"
            strokeWidth="15"
            strokeLinecap="round"
          />
          <path
            d="M156 76 C190 76 200 94 200 122 C200 152 190 172 156 172"
            fill="none"
            stroke="rgba(42,33,25,.12)"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* Empty mug: translucent glass so the pour reads as liquid inside it. */}
          <path
            d="M42 44 L158 44 L153 214 Q152 224 142 224 L58 224 Q48 224 47 214 Z"
            fill="rgba(255,255,255,.16)"
          />

          {/* The clip stays on the static parent so rising beer never spills out. */}
          <g clipPath="url(#beer-glass-clip)">
            <g className="beer-liquid">
              <rect x="46" y="68" width="108" height="156" fill="url(#beer-liquid-gradient)" />
              <ellipse cx="100" cy="68" rx="52" ry="6" fill="#f8d36c" opacity=".85" />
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
              d="M48 69 C47 57 58 52 67 58 C74 47 85 47 92 58 C101 45 112 46 118 58 C127 50 137 52 141 62 C148 57 153 62 152 69 Z"
              fill="url(#beer-foam-gradient)"
            />
            <circle cx="66" cy="60" r="3" fill="#fffaf0" opacity=".7" />
            <circle cx="90" cy="55" r="2.4" fill="#fffaf0" opacity=".65" />
            <circle cx="112" cy="56" r="3.4" fill="#fffaf0" opacity=".6" />
            <circle cx="134" cy="61" r="2.5" fill="#fffaf0" opacity=".7" />
          </g>

          <g className="beer-foam-overflow">
            <ellipse cx="82" cy="34" rx="11" ry="7" fill="url(#beer-foam-gradient)" />
            <ellipse cx="119" cy="33" rx="8" ry="5.5" fill="url(#beer-foam-gradient)" />
          </g>

          {/* Rim, outline, thick base and reflections stay above the beer. */}
          <path
            d="M42 44 L158 44 L153 214 Q152 224 142 224 L58 224 Q48 224 47 214 Z"
            fill="none"
            stroke="rgba(255,255,255,.85)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <ellipse
            cx="100"
            cy="44"
            rx="58"
            ry="9"
            fill="none"
            stroke="rgba(255,255,255,.9)"
            strokeWidth="3"
          />
          <path
            d="M60 60 L68 196"
            stroke="rgba(255,255,255,.5)"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M143 58 L138 150"
            stroke="rgba(255,255,255,.24)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M56 214 L144 214"
            stroke="rgba(255,255,255,.35)"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
