import { parse, type Font } from "opentype.js";

let cached: Font | null = null;
let pending: Promise<Font> | null = null;

/** Loads the same bundled font the server uses, once per browser session. */
export function loadMemeFont(): Promise<Font> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch("/fonts/anton/Anton-Regular.ttf")
      .then((response) => {
        if (!response.ok) throw new Error("Font del meme non disponibile");
        return response.arrayBuffer();
      })
      .then((buffer) => {
        cached = parse(buffer);
        return cached;
      })
      .catch((error) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}
