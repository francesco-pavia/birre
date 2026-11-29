import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "opentype.js";

// Parsed once per server process. The font is bundled with the app because
// serverless runtimes have no system fonts.
export const memeFont = parse(
  readFileSync(join(process.cwd(), "public", "fonts", "anton", "Anton-Regular.ttf")),
);
