import "server-only";

import sharp from "sharp";

import { createAdminClient } from "@/lib/supabase/admin";

import { MEME_TEMPLATE_BUCKET } from "./photos";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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

function textBlock(lines: string[], x: number, startY: number, lineHeight: number, fill: string) {
  if (lines.length === 0) return "";
  const tspans = lines
    .map((line, index) => `<tspan x="${x}" y="${startY + index * lineHeight}">${escapeXml(line)}</tspan>`)
    .join("");
  return `<text text-anchor="middle" font-family="Arial Black, DejaVu Sans, sans-serif" font-weight="900" font-size="${lineHeight * 0.92}" fill="${fill}" stroke="${fill}" stroke-width="${fill === "white" ? 0 : 9}">${tspans}</text>`;
}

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
  const top = wrap(topText ?? "", maxChars);
  const bottom = wrap(bottomText ?? "", maxChars);
  const x = width / 2;
  const topY = 30 + fontSize;
  const bottomY = height - 30 - Math.max(0, bottom.length - 1) * fontSize * 1.05;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${textBlock(top, x, topY, fontSize * 1.05, "black")}
    ${textBlock(top, x, topY, fontSize * 1.05, "white")}
    ${textBlock(bottom, x, bottomY, fontSize * 1.05, "black")}
    ${textBlock(bottom, x, bottomY, fontSize * 1.05, "white")}
  </svg>`;

  return sharp(image)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}
