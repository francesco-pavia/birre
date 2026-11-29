import { expect, test } from "@playwright/test";

import { captionSvg } from "../src/lib/daily/meme-captions";

const layout = { width: 800, height: 800, fontSize: 53, maxChars: 25 };

test("meme captions are vector paths, not font-dependent SVG text", () => {
  const svg = captionSvg("PERCHÉ QUESTO MEME?", "APERITIVO 🍺", layout);

  expect(svg).toMatch(/<path d="M/);
  expect(svg).not.toContain("<text");
  expect(svg).not.toContain("🍺");
  // Characters missing from the bundled font fall back to a question mark.
  expect(captionSvg(null, "🍺", layout)).toBe(captionSvg(null, "?", layout));
});
