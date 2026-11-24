"use server";

import { revalidatePath } from "next/cache";

import type { DailyActionState } from "@/lib/daily/actions";
import { createClient } from "@/lib/supabase/server";

import {
  MAX_PROFILE_PHOTO_BYTES,
  deleteProfilePhoto,
  uploadProfilePhoto,
} from "./photos";

const ok = (message: string): DailyActionState => ({ status: "saved", message });
const fail = (message: string): DailyActionState => ({ status: "error", message });

async function viewerId() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Authentication required");
  return { supabase, userId: user.id };
}

export async function updateProfile(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const displayName = String(formData.get("display_name") ?? "").trim();
  const nicknameRaw = String(formData.get("nickname") ?? "").trim();
  const bioRaw = String(formData.get("bio") ?? "").trim();
  const nickname = nicknameRaw.length > 0 ? nicknameRaw : null;
  const bio = bioRaw.length > 0 ? bioRaw : null;

  if (displayName.length < 1 || displayName.length > 50) {
    return fail("Il nome visualizzato deve avere tra 1 e 50 caratteri.");
  }

  if (nickname && nickname.length > 30) {
    return fail("Il soprannome può avere al massimo 30 caratteri.");
  }

  if (bio && bio.length > 500) {
    return fail("La bio può avere al massimo 500 caratteri.");
  }

  const { supabase, userId } = await viewerId();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, nickname, bio })
    .eq("id", userId);

  if (error) return fail("Non siamo riusciti a salvare il profilo. Riprova.");

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  revalidatePath("/");
  revalidatePath("/ranking");
  return ok("Profilo aggiornato.");
}

export async function saveProfilePhoto(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Scegli una foto dal tuo dispositivo.");
  }

  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return fail("La foto è troppo grande. Prova con un’immagine più piccola.");
  }

  if (file.type && !file.type.startsWith("image/")) {
    return fail("Il file deve essere un’immagine.");
  }

  const { supabase, userId } = await viewerId();
  const current = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();
  if (current.error) return fail("Non siamo riusciti a leggere il profilo.");

  let path: string;
  try {
    path = await uploadProfilePhoto(file);
  } catch {
    return fail("Non siamo riusciti a elaborare la foto. Prova con JPEG o PNG.");
  }

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", userId);

  if (error) {
    try {
      await deleteProfilePhoto(path);
    } catch (cleanupError) {
      console.error("[profile] orphan photo cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }
    return fail("Non siamo riusciti a salvare la foto. Riprova.");
  }

  if (current.data?.avatar_path) {
    try {
      await deleteProfilePhoto(current.data.avatar_path);
    } catch (cleanupError) {
      console.error("[profile] old photo cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }
  }

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  revalidatePath("/");
  revalidatePath("/ranking");
  return ok("Foto del profilo aggiornata.");
}

export async function removeProfilePhoto(
  _previous: DailyActionState,
  _formData: FormData,
): Promise<DailyActionState> {
  void _previous;
  void _formData;

  const { supabase, userId } = await viewerId();
  const current = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();
  if (current.error) return fail("Non siamo riusciti a leggere il profilo.");

  const path = current.data?.avatar_path;
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", userId);

  if (error) return fail("Non siamo riusciti a rimuovere la foto. Riprova.");

  if (path) {
    try {
      await deleteProfilePhoto(path);
    } catch (cleanupError) {
      console.error("[profile] photo cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }
  }

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  revalidatePath("/");
  revalidatePath("/ranking");
  return ok("Foto del profilo rimossa.");
}
