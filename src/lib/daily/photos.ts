import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

export const PHOTO_BUCKET = "daily-photos";

/** Vercel caps request bodies near 4.5 MB, and the browser resizes before send. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1600;
const SIGNED_URL_SECONDS = 60 * 60;

/**
 * Re-encode an upload so no EXIF survives, including GPS location. `rotate()`
 * applies the orientation tag before the metadata is dropped, and sharp writes
 * no metadata unless asked to. This is the authoritative strip: whatever the
 * browser did or did not remove cannot be trusted.
 */
export async function normalizePhoto(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/** Store a normalized image under an unguessable name and return its path. */
export async function uploadDailyPhoto(image: Buffer): Promise<string> {
  const path = `${randomUUID()}.jpg`;
  const admin = createAdminClient();

  const { error } = await admin.storage.from(PHOTO_BUCKET).upload(path, image, {
    contentType: "image/jpeg",
    upsert: false,
  });

  if (error) throw new Error(error.message);

  return path;
}

export async function deleteDailyPhotos(paths: string[]): Promise<void> {
  if (paths.length === 0) return;

  const admin = createAdminClient();
  const { error } = await admin.storage.from(PHOTO_BUCKET).remove(paths);

  if (error) throw new Error(error.message);
}

/** The bucket is private, so members only ever see a short-lived signed URL. */
export async function signDailyPhotoUrl(path: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);

  if (error) {
    console.error("[daily] photo signing failed", { message: error.message });
    return null;
  }

  return data.signedUrl;
}

/**
 * Delete images whose 30-day retention window has passed, then record that they
 * are gone. The result and the hidden month/year stay in the activity row.
 */
export async function sweepExpiredDailyPhotos(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  const { data, error } = await supabase.rpc("list_expired_daily_photos");
  if (error) throw new Error(error.message);

  const paths = data.map((row) => row.photo_path);
  if (paths.length === 0) return;

  await deleteDailyPhotos(paths);

  const { error: markError } = await supabase.rpc("mark_daily_photos_deleted", {
    p_paths: paths,
  });
  if (markError) throw new Error(markError.message);
}
