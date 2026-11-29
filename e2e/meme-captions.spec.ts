import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";
import { parse } from "opentype.js";

import {
  DEFAULT_CAPTION_STYLE,
  normalizeCaption,
  normalizeCaptions,
  type MemeCaption,
} from "../src/lib/daily/meme-caption-types";
import { captionSvg } from "../src/lib/daily/meme-captions";

const font = parse(readFileSync("public/fonts/anton/Anton-Regular.ttf"));
const layout = { width: 800, height: 800, fontSize: 53 };

function caption(text: string, patch: Partial<MemeCaption> = {}): MemeCaption {
  return { ...DEFAULT_CAPTION_STYLE, text, ...patch };
}

test("meme captions are vector paths, not font-dependent SVG text", () => {
  const svg = captionSvg(font, [caption("PERCHÉ QUESTO MEME?")], layout);

  expect(svg).toMatch(/<path d="M/);
  expect(svg).not.toContain("<text");
  expect(captionSvg(font, [caption("🍺")], layout)).toBe(
    captionSvg(font, [caption("?")], layout),
  );
});

test("caption styles change the rendered overlay", () => {
  const plain = captionSvg(font, [caption("APERITIVO")], layout);
  const styled = captionSvg(font, [
    caption("aperitivo", {
      color: "coral",
      outlineColor: "gold",
      outlineWidth: 0.25,
      rotation: 30,
      background: true,
      letterSpacing: 0.1,
      lineHeight: 1.4,
      align: "left",
      uppercase: false,
    }),
  ], layout);

  expect(styled).toContain('stroke="#c8871a"');
  expect(styled).toContain('fill="#e06a4a"');
  expect(styled).toContain("rotate(30");
  expect(styled).toContain("<rect");
  expect(styled).not.toBe(plain);
});

test("untrusted caption input is clamped and capped at three", () => {
  expect(normalizeCaptions([{ text: "uno" }, { text: "due" }, { text: "tre" }, { text: "quattro" }])).toHaveLength(3);
  expect(normalizeCaption({ text: "x", x: 200, y: -10, scale: 9, color: "violette" })).toMatchObject({
    x: 100,
    y: 0,
    scale: 1.6,
    color: "white",
  });
  expect(normalizeCaption({ text: "   " })).toBeNull();
});
