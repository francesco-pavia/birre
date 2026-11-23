import "server-only";

import { randomUUID } from "node:crypto";

import { normalizePhoto } from "@/lib/daily/photos";
import { createAdminClient } from "@/lib/supabase/admin";

export const PROFILE_BUCKET = "profile-photos";
export const MAX_PROFILE_PHOTO_BYTES = 4 * 1024 * 1024;
const URL_TTL = 60 * 60;

export async function uploadProfilePhoto(file: File): Promise<string> {
  const image = await normalizePhoto(Buffer.from(await file.arrayBuffer()));
  const path = `${randomUUID()}.jpg`;
  const admin = createAdminClient();

  const { error } = await admin.storage.from(PROFILE_BUCKET).upload(path, image, {
    contentType: "image/jpeg",
    upsert: false,
  });

  if (error) throw new Error(error.message);
  return path;
}

export async function deleteProfilePhoto(path: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.storage.from(PROFILE_BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

export async function signProfilePhoto(path: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(PROFILE_BUCKET)
    .createSignedUrl(path, URL_TTL);

  if (error) {
    console.error("[profile] photo signing failed", { message: error.message });
    return null;
  }

  return data.signedUrl;
}
