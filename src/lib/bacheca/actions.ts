"use server";

import { revalidatePath } from "next/cache";

import { getIdentity } from "@/lib/auth/identity";
import { daysInMonth } from "@/lib/daily/format";
import {
  MAX_PHOTO_BYTES,
  deleteDailyPhotos,
  normalizePhoto,
  uploadDailyPhoto,
} from "@/lib/daily/photos";
import { createClient } from "@/lib/supabase/server";

export type BachecaActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

const INITIAL: BachecaActionState = { status: "idle" };

function revalidateBacheca(): void {
  revalidatePath("/bacheca");
  revalidatePath("/");
}

export async function addMemoryBoardPhoto(
  _previous: BachecaActionState,
  formData: FormData,
): Promise<BachecaActionState> {
  const file = formData.get("photo");
  const caption = String(formData.get("caption") ?? "").trim();
  const month = Number(formData.get("month"));
  const year = Number(formData.get("year"));
  const rawDay = String(formData.get("day") ?? "").trim();
  const day = rawDay === "" ? null : Number(rawDay);

  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Scegli una foto del gruppo." };
  }

  if (file.size > MAX_PHOTO_BYTES) {
    return {
      status: "error",
      message: "La foto è troppo grande. Riprova: l’app la ridimensiona prima dell’invio.",
    };
  }

  if (file.type && !file.type.startsWith("image/")) {
    return { status: "error", message: "Il file deve essere un’immagine." };
  }

  if (caption.length > 140) {
    return { status: "error", message: "La didascalia può arrivare a 140 caratteri." };
  }

  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100
  ) {
    return { status: "error", message: "Indica mese e anno della foto." };
  }

  if (
    day !== null &&
    (!Number.isInteger(day) || day < 1 || day > daysInMonth(month, year))
  ) {
    return { status: "error", message: "Il giorno non è valido per quel mese." };
  }

  const identity = await getIdentity();
  if (!identity || identity.membership?.status !== "active") {
    return INITIAL;
  }

  let path: string;
  try {
    const normalized = await normalizePhoto(Buffer.from(await file.arrayBuffer()));
    path = await uploadDailyPhoto(normalized);
  } catch (error) {
    console.error("[bacheca] photo upload failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return {
      status: "error",
      message: "Non siamo riusciti a elaborare la foto. Prova con un’immagine JPEG o PNG.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_memory_board_photo", {
    p_object_path: path,
    p_caption: caption,
    p_taken_month: month,
    p_taken_year: year,
    p_taken_day: day,
  });

  if (error) {
    try {
      await deleteDailyPhotos([path]);
    } catch (cleanupError) {
      console.error("[bacheca] orphan photo cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }
    console.error("[bacheca] photo registration failed", {
      code: error.code,
      message: error.message,
    });
    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere la foto. Riprova.",
    };
  }

  revalidateBacheca();
  return { status: "saved", message: "Foto aggiunta alla Bacheca." };
}

export async function removeMemoryBoardPhoto(
  _previous: BachecaActionState,
  formData: FormData,
): Promise<BachecaActionState> {
  const id = String(formData.get("photo_id") ?? "");
  if (!id) return INITIAL;

  const identity = await getIdentity();
  if (!identity || identity.membership?.status !== "active") {
    return INITIAL;
  }

  const supabase = await createClient();
  // The delete policy is the authority: only the uploader or an administrator
  // gets a row back here.
  const { data, error } = await supabase
    .from("memory_board_photos")
    .delete()
    .eq("id", id)
    .select("object_path")
    .maybeSingle();

  if (error || !data) {
    console.error("[bacheca] photo delete failed", {
      code: error?.code,
      message: error?.message ?? "not found or not allowed",
    });
    return {
      status: "error",
      message: "Non siamo riusciti a rimuovere la foto. Riprova.",
    };
  }

  try {
    await deleteDailyPhotos([data.object_path]);
  } catch (cleanupError) {
    console.error("[bacheca] photo object cleanup failed", {
      message: cleanupError instanceof Error ? cleanupError.message : "unknown",
    });
  }

  revalidateBacheca();
  return { status: "saved", message: "Foto rimossa dalla Bacheca." };
}
