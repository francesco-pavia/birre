import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "opentype.js";

// Anton is bundled with the app: serverless runtimes have no system fonts, so
// captions must be converted to vector paths instead of relying on SVG <text>.
const font = parse(
  readFileSync(join(process.cwd(), "src", "lib", "daily", "fonts", "Anton-Regular.ttf")),
);

export type MemeCaptionLayout = {
  width: number;
  height: number;
  fontSize: number;
  maxChars: number;
};

function wrap(value: string, maxChars: number): string[] {
  const words = value.toUpperCase().split(/\s+/).filter(Boolean);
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

function captionPath(text: string, x: number, y: number, fontSize: number): string {
  // Characters outside the bundled font (for example emoji) become a question
  // mark rather than a missing-glyph box.
  const supported = [...text]
    .map((character) => (font.charToGlyphIndex(character) > 0 ? character : "?"))
    .join("");
  const width = font.getAdvanceWidth(supported, fontSize);
  return font.getPath(supported, x - width / 2, y, fontSize).toPathData(1);
}

function captionBlock(lines: string[], x: number, startY: number, lineHeight: number) {
  if (lines.length === 0) return "";
  const fontSize = lineHeight * 0.92;
  return lines
    .map((line, index) => {
      const path = captionPath(line, x, startY + index * lineHeight, fontSize);
      // Black outline first, white fill on top: the classic meme caption look.
      return `<path d="${path}" fill="black" stroke="black" stroke-width="9" stroke-linejoin="round"/><path d="${path}" fill="white"/>`;
    })
    .join("");
}

/** Builds an overlay whose captions are vector paths, so rendering does not
 * depend on any font installed on the server. */
export function captionSvg(
  topText: string | null,
  bottomText: string | null,
  { width, height, fontSize, maxChars }: MemeCaptionLayout,
): string {
  const top = wrap(topText ?? "", maxChars);
  const bottom = wrap(bottomText ?? "", maxChars);
  const x = width / 2;
  const topY = 30 + fontSize;
  const bottomY = height - 30 - Math.max(0, bottom.length - 1) * fontSize * 1.05;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${captionBlock(top, x, topY, fontSize * 1.05)}
    ${captionBlock(bottom, x, bottomY, fontSize * 1.05)}
  </svg>`;
}
