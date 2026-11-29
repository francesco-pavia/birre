import type { Font } from "opentype.js";

import {
  MEME_CAPTION_COLORS,
  type MemeCaption,
} from "./meme-caption-types";

export type MemeCaptionLayout = {
  width: number;
  height: number;
  fontSize: number;
};

function wrap(value: string, maxChars: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function lineWidth(font: Font, line: string, fontSize: number): number {
  return font.getAdvanceWidth(line, fontSize);
}

function linePath(font: Font, line: string, x: number, baseline: number, fontSize: number): string {
  return font.getPath(line, x, baseline, fontSize).toPathData(1);
}

function captionGroup(font: Font, caption: MemeCaption, layout: MemeCaptionLayout): string {
  const supported = [...caption.text]
    .map((character) => (font.charToGlyphIndex(character) > 0 ? character : "?"))
    .join("");
  const text = caption.uppercase ? supported.toUpperCase() : supported;
  const fontSize = layout.fontSize * caption.scale;
  const maxChars = Math.max(8, Math.floor(layout.width / (fontSize * 0.62)));
  const lines = wrap(text, maxChars);
  if (lines.length === 0) return "";

  const widths = lines.map((line) => lineWidth(font, line, fontSize));
  const blockWidth = Math.max(...widths);
  const lineStep = fontSize * caption.lineHeight;
  const blockHeight = lines.length * lineStep;
  const cx = (layout.width * caption.x) / 100;
  const cy = (layout.height * caption.y) / 100;
  const transform = caption.rotation
    ? ` transform="rotate(${round(caption.rotation)} ${round(cx)} ${round(cy)})"`
    : "";

  const pieces: string[] = [];
  if (caption.background) {
    const padding = fontSize * 0.35;
    pieces.push(
      `<rect x="${round(cx - blockWidth / 2 - padding)}" y="${round(cy - blockHeight / 2 - padding * 0.6)}" ` +
        `width="${round(blockWidth + padding * 2)}" height="${round(blockHeight + padding * 1.2)}" ` +
        `rx="${round(padding * 0.8)}" fill="rgba(20,16,12,0.62)"/>`,
    );
  }

  const fill = MEME_CAPTION_COLORS[caption.color];
  const outline = MEME_CAPTION_COLORS[caption.outlineColor];
  const strokeWidth = caption.outlineWidth * fontSize;

  lines.forEach((line, index) => {
    const width = widths[index];
    const x =
      caption.align === "left"
        ? cx - blockWidth / 2
        : caption.align === "right"
          ? cx + blockWidth / 2 - width
          : cx - width / 2;
    const baseline = cy - blockHeight / 2 + lineStep * (index + 0.5) + fontSize * 0.32;
    const path = linePath(font, line, x, baseline, fontSize);
    if (strokeWidth > 0) {
      // Outline below the fill: librsvg does not reliably honour paint-order.
      pieces.push(
        `<path d="${path}" fill="none" stroke="${outline}" stroke-width="${round(strokeWidth)}" stroke-linejoin="round"/>`,
      );
    }
    pieces.push(`<path d="${path}" fill="${fill}"/>`);
  });

  return `<g${transform}>${pieces.join("")}</g>`;
}

/** Builds an overlay whose captions are vector paths, so rendering does not
 * depend on any font installed on the server or in the browser. */
export function captionSvg(
  font: Font,
  captions: MemeCaption[],
  { width, height, fontSize }: MemeCaptionLayout,
): string {
  const groups = captions
    .filter((caption) => caption.text.trim().length > 0)
    .slice(0, 3)
    .map((caption) => captionGroup(font, caption, { width, height, fontSize }))
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${groups}</svg>`;
}
