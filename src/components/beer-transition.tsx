"use client";

import type { BeerPhase } from "@/lib/ui/use-beer-navigation";

const BUBBLES = [
  { cx: 72, cy: 204, r: 3, delay: "120ms", duration: "1500ms" },
  { cx: 92, cy: 212, r: 3.4, delay: "520ms", duration: "1750ms" },
  { cx: 112, cy: 198, r: 2.4, delay: "260ms", duration: "1350ms" },
  { cx: 134, cy: 210, r: 3.2, delay: "780ms", duration: "1600ms" },
  { cx: 80, cy: 186, r: 2.2, delay: "980ms", duration: "1250ms" },
  { cx: 126, cy: 188, r: 3, delay: "400ms", duration: "1900ms" },
] as const;

const HANDLE_OUTER = "M166 68 C204 64 220 84 220 122 C220 160 204 180 166 178";
const HANDLE_HIGHLIGHT = "M172 74 C202 72 212 88 212 122 C212 154 202 170 172 170";

/**
 * Fixed, decorative overlay shown while the shell switches primary pages.
 * The Bavarian stein holds its final "full mug" state until the parent unmounts it.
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
        <svg className="beer-glass" viewBox="0 0 240 280" focusable="false">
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
              <path d="M56 45 L164 45 L161 218 Q160 227 152 227 L68 227 Q60 227 59 218 Z" />
            </clipPath>
          </defs>

          {/* Heavy glass handle, drawn behind the body so the wall stays in front. */}
          <path
            d={HANDLE_OUTER}
            fill="none"
            stroke="rgba(255,255,255,.75)"
            strokeWidth="26"
            strokeLinecap="round"
          />
          <path
            d={HANDLE_OUTER}
            fill="none"
            stroke="rgba(42,33,25,.13)"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <path
            d={HANDLE_HIGHLIGHT}
            fill="none"
            stroke="rgba(255,255,255,.5)"
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Empty stein: almost straight, sturdy glass with a heavy foot. */}
          <path
            d="M48 40 L172 40 L167 226 Q166 238 154 238 L66 238 Q54 238 53 226 Z"
            fill="rgba(255,255,255,.16)"
          />

          {/* The clip stays on the static parent so rising beer never spills out. */}
          <g clipPath="url(#beer-glass-clip)">
            <g className="beer-liquid">
              <rect x="52" y="66" width="116" height="166" fill="url(#beer-liquid-gradient)" />
              <ellipse cx="110" cy="66" rx="56" ry="6" fill="#f8d36c" opacity=".85" />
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
            {/* A cream shadow peeks below the taller head so the extra foam has depth. */}
            <path
              d="M56 72 C54 58 64 54 72 58 C78 46 92 44 98 57 C105 43 119 42 125 56 C134 45 147 48 152 60 C159 56 164 60 164 72 Z"
              fill="#e7d4af"
              opacity=".75"
            />
            <path
              d="M56 69 C54 54 62 49 70 53 C74 40 88 38 94 52 C100 36 114 34 120 51 C128 38 142 40 146 55 C155 50 164 56 164 69 Z"
              fill="url(#beer-foam-gradient)"
            />
            <ellipse cx="110" cy="68" rx="54" ry="6" fill="#fffaf0" opacity=".55" />
            <circle cx="70" cy="49" r="3.2" fill="#fffaf0" opacity=".75" />
            <circle cx="94" cy="42" r="3" fill="#fffaf0" opacity=".7" />
            <circle cx="120" cy="38" r="3.4" fill="#fffaf0" opacity=".65" />
            <circle cx="146" cy="48" r="2.8" fill="#fffaf0" opacity=".7" />
            <circle cx="82" cy="58" r="2.4" fill="#fffdf7" opacity=".8" />
            <circle cx="134" cy="57" r="2.6" fill="#fffdf7" opacity=".7" />
          </g>

          <g className="beer-foam-overflow">
            <ellipse cx="66" cy="42" rx="8" ry="6" fill="url(#beer-foam-gradient)" />
            <ellipse cx="88" cy="33" rx="12" ry="8" fill="url(#beer-foam-gradient)" />
            <ellipse cx="108" cy="27" rx="10" ry="7" fill="url(#beer-foam-gradient)" />
            <ellipse cx="130" cy="32" rx="11" ry="7" fill="url(#beer-foam-gradient)" />
            <ellipse cx="150" cy="41" rx="8" ry="6" fill="url(#beer-foam-gradient)" />
            <circle cx="102" cy="24" r="2.4" fill="#fffdf7" opacity=".8" />
            <circle cx="134" cy="28" r="2" fill="#fffdf7" opacity=".7" />
          </g>

          {/* Reinforced base, glass facets and a subtle Bavarian diamond etch. */}
          <path
            d="M54 216 L166 216 L167 226 Q166 238 154 238 L66 238 Q54 238 53 226 Z"
            fill="rgba(255,255,255,.2)"
          />
          <path d="M76 194 L86 204 L76 214 L66 204 Z" fill="#6d8fae" opacity=".3" />
          <path d="M100 194 L110 204 L100 214 L90 204 Z" fill="#fffaf0" opacity=".26" />
          <path d="M124 194 L134 204 L124 214 L114 204 Z" fill="#6d8fae" opacity=".3" />
          <path d="M148 194 L158 204 L148 214 L138 204 Z" fill="#fffaf0" opacity=".26" />

          {/* Outline, thick rim, base rings and reflections stay above the beer. */}
          <path
            d="M48 40 L172 40 L167 226 Q166 238 154 238 L66 238 Q54 238 53 226 Z"
            fill="none"
            stroke="rgba(255,255,255,.85)"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <ellipse
            cx="110"
            cy="40"
            rx="62"
            ry="10"
            fill="none"
            stroke="rgba(255,255,255,.9)"
            strokeWidth="4"
          />
          <ellipse
            cx="110"
            cy="40"
            rx="55"
            ry="7"
            fill="none"
            stroke="rgba(255,255,255,.45)"
            strokeWidth="2"
          />
          <path
            d="M55 220 L165 220"
            stroke="rgba(255,255,255,.55)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M59 231 L161 231"
            stroke="rgba(255,255,255,.35)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M68 58 L74 200"
            stroke="rgba(255,255,255,.5)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M150 58 L146 150"
            stroke="rgba(255,255,255,.22)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M92 62 L92 208" stroke="rgba(255,255,255,.08)" strokeWidth="2" />
          <path d="M128 62 L128 208" stroke="rgba(255,255,255,.08)" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}
