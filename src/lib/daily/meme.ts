import "server-only";

import sharp from "sharp";

import { createAdminClient } from "@/lib/supabase/admin";

import { captionSvg } from "./meme-captions";
import { MEME_TEMPLATE_BUCKET } from "./photos";

/** Composes the captions onto the private template on the server, so the image
 * never has to be drawn in a browser canvas (no CORS or tainted-canvas issues). */
export async function renderMeme(
  templatePath: string,
  topText: string | null,
  bottomText: string | null,
): Promise<Buffer> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(MEME_TEMPLATE_BUCKET).download(templatePath);
  if (error || !data) throw new Error(error?.message ?? "Template not found");

  const image = Buffer.from(await data.arrayBuffer());
  const metadata = await sharp(image).metadata();
  const width = metadata.width ?? 800;
  const height = metadata.height ?? 800;
  const fontSize = Math.round(width / 15);
  const maxChars = Math.max(8, Math.floor(width / (fontSize * 0.62)));

  const svg = captionSvg(topText, bottomText, { width, height, fontSize, maxChars });

  return sharp(image)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}
