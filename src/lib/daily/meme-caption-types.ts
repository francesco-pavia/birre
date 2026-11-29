/** Shared caption model for the Make it Meme editor, preview and server renderer. */

export const MEME_CAPTION_MAX = 3;
export const MEME_TEXT_MAX = 60;

export const MEME_CAPTION_COLORS = {
  white: "#ffffff",
  ink: "#2a2119",
  cream: "#fff4d6",
  gold: "#c8871a",
  coral: "#e06a4a",
  green: "#3f6a49",
} as const;

export type MemeCaptionColor = keyof typeof MEME_CAPTION_COLORS;
export const MEME_CAPTION_COLOR_NAMES = Object.keys(MEME_CAPTION_COLORS) as MemeCaptionColor[];

export const MEME_CAPTION_ALIGNS = ["left", "center", "right"] as const;
export type MemeCaptionAlign = (typeof MEME_CAPTION_ALIGNS)[number];

export type MemeCaption = {
  text: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  align: MemeCaptionAlign;
  uppercase: boolean;
  color: MemeCaptionColor;
  outlineColor: MemeCaptionColor;
  outlineWidth: number;
  background: boolean;
  letterSpacing: number;
  lineHeight: number;
};

export const DEFAULT_CAPTION_STYLE = {
  x: 50,
  y: 50,
  scale: 1,
  rotation: 0,
  align: "center",
  uppercase: true,
  color: "white",
  outlineColor: "ink",
  outlineWidth: 0.17,
  background: false,
  letterSpacing: 0,
  lineHeight: 1.05,
} satisfies Omit<MemeCaption, "text">;

export const LIMITS = {
  x: [0, 100],
  y: [0, 100],
  scale: [0.6, 1.6],
  rotation: [-180, 180],
  outlineWidth: [0, 0.25],
  letterSpacing: [-0.05, 0.2],
  lineHeight: [0.9, 1.6],
} as const;

function clamp(value: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/** Clamps untrusted input to the values the renderer and the database accept. */
export function normalizeCaption(value: unknown, fallbackY = 50): MemeCaption | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const text = typeof raw.text === "string" ? raw.text.trim().slice(0, MEME_TEXT_MAX) : "";
  if (!text) return null;

  const color = MEME_CAPTION_COLOR_NAMES.includes(raw.color as MemeCaptionColor)
    ? (raw.color as MemeCaptionColor)
    : DEFAULT_CAPTION_STYLE.color;
  const outlineColor = MEME_CAPTION_COLOR_NAMES.includes(raw.outlineColor as MemeCaptionColor)
    ? (raw.outlineColor as MemeCaptionColor)
    : DEFAULT_CAPTION_STYLE.outlineColor;
  const align = MEME_CAPTION_ALIGNS.includes(raw.align as MemeCaptionAlign)
    ? (raw.align as MemeCaptionAlign)
    : DEFAULT_CAPTION_STYLE.align;

  return {
    text,
    x: clamp(raw.x, LIMITS.x, DEFAULT_CAPTION_STYLE.x),
    y: clamp(raw.y, LIMITS.y, fallbackY),
    scale: clamp(raw.scale, LIMITS.scale, DEFAULT_CAPTION_STYLE.scale),
    rotation: clamp(raw.rotation, LIMITS.rotation, DEFAULT_CAPTION_STYLE.rotation),
    align,
    uppercase: typeof raw.uppercase === "boolean" ? raw.uppercase : DEFAULT_CAPTION_STYLE.uppercase,
    color,
    outlineColor,
    outlineWidth: clamp(raw.outlineWidth, LIMITS.outlineWidth, DEFAULT_CAPTION_STYLE.outlineWidth),
    background: typeof raw.background === "boolean" ? raw.background : DEFAULT_CAPTION_STYLE.background,
    letterSpacing: clamp(raw.letterSpacing, LIMITS.letterSpacing, DEFAULT_CAPTION_STYLE.letterSpacing),
    lineHeight: clamp(raw.lineHeight, LIMITS.lineHeight, DEFAULT_CAPTION_STYLE.lineHeight),
  };
}

/** Accepts at most three captions; invalid entries are dropped. */
export function normalizeCaptions(value: unknown): MemeCaption[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MEME_CAPTION_MAX)
    .map((entry) => normalizeCaption(entry))
    .filter((entry): entry is MemeCaption => entry !== null);
}

/** Captions stored before free positioning used the old top/bottom slots. */
export function legacyCaptions(topText: string | null, bottomText: string | null): MemeCaption[] {
  return [
    topText ? normalizeCaption({ ...DEFAULT_CAPTION_STYLE, text: topText, y: 10 }) : null,
    bottomText ? normalizeCaption({ ...DEFAULT_CAPTION_STYLE, text: bottomText, y: 90 }) : null,
  ].filter((entry): entry is MemeCaption => entry !== null);
}
