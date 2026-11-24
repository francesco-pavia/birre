import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

export const PHOTO_BUCKET = "daily-photos";
export const PROOF_BUCKET = "challenge-proof";
export const MEME_TEMPLATE_BUCKET = "meme-templates";
export const MEME_SUBMISSION_BUCKET = "meme-submissions";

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

async function upload(bucket: string, image: Buffer): Promise<string> {
  const path = `${randomUUID()}.jpg`;
  const admin = createAdminClient();

  const { error } = await admin.storage.from(bucket).upload(path, image, {
    contentType: "image/jpeg",
    upsert: false,
  });

  if (error) throw new Error(error.message);

  return path;
}

async function remove(bucket: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;

  const admin = createAdminClient();
  const { error } = await admin.storage.from(bucket).remove(paths);

  if (error) throw new Error(error.message);
}

async function sign(bucket: string, path: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_SECONDS);

  if (error) {
    console.error("[daily] image signing failed", { bucket, message: error.message });
    return null;
  }

  return data.signedUrl;
}

/** Store a normalized image under an unguessable name and return its path. */
export function uploadDailyPhoto(image: Buffer): Promise<string> {
  return upload(PHOTO_BUCKET, image);
}

export function uploadChallengeProof(image: Buffer): Promise<string> {
  return upload(PROOF_BUCKET, image);
}

export function uploadMemeTemplate(image: Buffer): Promise<string> {
  return upload(MEME_TEMPLATE_BUCKET, image);
}

export function uploadMemeSubmission(image: Buffer): Promise<string> {
  return upload(MEME_SUBMISSION_BUCKET, image);
}

export function deleteMemeSubmissions(paths: string[]): Promise<void> {
  return remove(MEME_SUBMISSION_BUCKET, paths);
}

export function deleteDailyPhotos(paths: string[]): Promise<void> {
  return remove(PHOTO_BUCKET, paths);
}

export function deleteChallengeProof(paths: string[]): Promise<void> {
  return remove(PROOF_BUCKET, paths);
}

export function deleteTeamProof(paths: string[]): Promise<void> {
  return remove(PROOF_BUCKET, paths);
}

/** The buckets are private, so members only ever see a short-lived signed URL. */
export function signDailyPhotoUrl(path: string): Promise<string | null> {
  return sign(PHOTO_BUCKET, path);
}

export function signChallengeProofUrl(path: string): Promise<string | null> {
  return sign(PROOF_BUCKET, path);
}

export function signMemeTemplateUrl(path: string): Promise<string | null> {
  return sign(MEME_TEMPLATE_BUCKET, path);
}

export function signMemeSubmissionUrl(path: string): Promise<string | null> {
  return sign(MEME_SUBMISSION_BUCKET, path);
}

/**
 * Delete images whose 30-day retention window has passed, then record that they
 * are gone. The result and the review decision stay in the activity history.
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

export async function sweepExpiredChallengeProof(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  const { data, error } = await supabase.rpc("list_expired_challenge_proof");
  if (error) throw new Error(error.message);

  const paths = data.map((row) => row.proof_path);
  if (paths.length === 0) return;

  await deleteChallengeProof(paths);

  const { error: markError } = await supabase.rpc("mark_challenge_proof_deleted", {
    p_paths: paths,
  });
  if (markError) throw new Error(markError.message);
}

export async function sweepExpiredTeamProof(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  const { data, error } = await supabase.rpc("list_expired_team_proof");
  if (error) throw new Error(error.message);

  const paths = data.map((row) => row.proof_path);
  if (paths.length === 0) return;

  await deleteTeamProof(paths);

  const { error: markError } = await supabase.rpc("mark_team_proof_deleted", {
    p_paths: paths,
  });
  if (markError) throw new Error(markError.message);
}

export async function sweepExpiredMemeSubmissions(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  const { data, error } = await supabase.rpc("list_expired_meme_submissions");
  if (error) throw new Error(error.message);

  const paths = data.map((row) => row.object_path);
  if (paths.length === 0) return;

  await deleteMemeSubmissions(paths);

  const { error: markError } = await supabase.rpc("mark_meme_submissions_deleted", {
    p_paths: paths,
  });
  if (markError) throw new Error(markError.message);
}
