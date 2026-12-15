"use server";

import { revalidatePath } from "next/cache";

import { revalidatePlay } from "@/lib/play/revalidation";

import { getIdentity } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

import { daysInMonth } from "./format";
import { normalizeCaptions } from "./meme-caption-types";
import { renderMeme } from "./meme";
import {
  MAX_PHOTO_BYTES,
  deleteChallengeProof,
  deleteDailyPhotos,
  normalizePhoto,
  uploadChallengeProof,
  uploadDailyPhoto,
  uploadMemeSubmission,
  uploadMemeTemplate,
} from "./photos";

export type DailyActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export async function voteDailyPoll(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const option = Number(formData.get("option"));

  if (
    !activityId ||
    !Number.isInteger(option) ||
    option < 0 ||
    option > 5
  ) {
    return { status: "error", message: "Voto non valido. Ricarica la pagina." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("vote_daily_poll", {
    p_activity_id: activityId,
    p_option_index: option,
  });

  if (error) {
    console.error("[daily] poll vote failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("closed")
        ? "Il sondaggio è chiuso."
        : "Non siamo riusciti a registrare il voto. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();

  return { status: "saved" };
}

export async function proposePoll(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const question = String(formData.get("question") ?? "").trim();
  const options = [1, 2, 3]
    .map((slot) => String(formData.get(`option_${slot}`) ?? "").trim())
    .filter((option) => option.length > 0);

  if (question.length < 5) {
    return { status: "error", message: "Scrivi una domanda di almeno 5 caratteri." };
  }

  if (options.length < 2) {
    return { status: "error", message: "Servono almeno due opzioni." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_poll", {
    p_question: question,
    p_options: options,
  });

  if (error) {
    console.error("[daily] poll proposal failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere il sondaggio. Riprova.",
    };
  }

  revalidatePlay();

  return { status: "saved", message: "Sondaggio aggiunto al pool." };
}

export async function guessDailyPhoto(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const month = Number(formData.get("month"));
  const year = Number(formData.get("year"));

  if (
    !activityId ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100
  ) {
    return { status: "error", message: "Ipotesi non valida. Ricarica la pagina." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("guess_daily_photo", {
    p_activity_id: activityId,
    p_month: month,
    p_year: year,
  });

  if (error) {
    console.error("[daily] photo guess failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("already recorded")
        ? "Hai già risposto: l’ipotesi non si può cambiare."
        : error.message.includes("closed")
          ? "La foto del giorno è chiusa."
          : "Non siamo riusciti a registrare l’ipotesi. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();

  return { status: "saved" };
}

export async function proposePhoto(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const file = formData.get("photo");
  const month = Number(formData.get("month"));
  const year = Number(formData.get("year"));
  const rawDay = String(formData.get("day") ?? "").trim();
  const day = rawDay === "" ? null : Number(rawDay);
  const title = String(formData.get("title") ?? "").trim();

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

  if (title.length > 0 && (title.length < 5 || title.length > 140)) {
    return {
      status: "error",
      message: "Il titolo deve essere tra 5 e 140 caratteri.",
    };
  }

  const identity = await getIdentity();
  if (!identity || identity.membership?.status !== "active") {
    return {
      status: "error",
      message: "Solo i membri del gruppo possono proporre una foto.",
    };
  }

  let path: string;
  try {
    const normalized = await normalizePhoto(Buffer.from(await file.arrayBuffer()));
    path = await uploadDailyPhoto(normalized);
  } catch (uploadError) {
    console.error("[daily] photo upload failed", {
      message: uploadError instanceof Error ? uploadError.message : "unknown",
    });

    return {
      status: "error",
      message:
        "Non siamo riusciti a elaborare la foto. Prova con un’immagine JPEG o PNG.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_photo", {
    p_path: path,
    p_month: month,
    p_year: year,
    p_day: day,
    p_title: title === "" ? null : title,
  });

  if (error) {
    // The image is already stored; do not leave an orphan behind.
    try {
      await deleteDailyPhotos([path]);
    } catch (cleanupError) {
      console.error("[daily] orphan photo cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }

    console.error("[daily] photo proposal failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere la foto al pool. Riprova.",
    };
  }

  revalidatePlay();

  return { status: "saved", message: "Foto aggiunta al pool." };
}

export async function proposeCustomChallenge(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const form = String(formData.get("form") ?? "");
  const evidence = String(formData.get("evidence") ?? "");
  const objective = String(formData.get("objective") ?? "").trim();
  const unit = String(formData.get("unit") ?? "").trim();
  const targetRaw = String(formData.get("target") ?? "").trim();
  const reward = Number(formData.get("reward"));

  if (form !== "numeric" && form !== "task") {
    return { status: "error", message: "Scegli il tipo di obiettivo." };
  }

  if (evidence !== "numeric_result" && evidence !== "proof") {
    return { status: "error", message: "Scegli come si dimostra il risultato." };
  }

  if (objective.length < 5 || objective.length > 140) {
    return {
      status: "error",
      message: "L’obiettivo deve avere tra 5 e 140 caratteri.",
    };
  }

  if (![25, 50, 100].includes(reward)) {
    return { status: "error", message: "La ricompensa deve essere 25, 50 o 100 Birre." };
  }

  let target: number | null = null;
  if (form === "numeric") {
    target = Number(targetRaw);
    if (!unit || unit.length > 20) {
      return { status: "error", message: "Indica un’unità di misura (max 20 caratteri)." };
    }
    if (!Number.isFinite(target) || target <= 0) {
      return { status: "error", message: "Indica un obiettivo numerico maggiore di zero." };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_custom_challenge", {
    p_form: form,
    p_evidence: evidence,
    p_objective: objective,
    p_unit: form === "numeric" ? unit : null,
    p_target: form === "numeric" ? target : null,
    p_reward: reward,
  });

  if (error) {
    console.error("[daily] challenge proposal failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere la sfida al pool. Riprova.",
    };
  }

  revalidatePlay();

  return { status: "saved", message: "Sfida aggiunta al pool." };
}

export async function submitChallengeCompletion(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const valueRaw = String(formData.get("value") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const file = formData.get("proof");

  if (!activityId) {
    return { status: "error", message: "Attività non valida. Ricarica la pagina." };
  }

  let value: number | null = null;
  if (valueRaw.length > 0) {
    value = Number(valueRaw);
    if (!Number.isFinite(value) || value < 0) {
      return { status: "error", message: "Il risultato deve essere un numero positivo." };
    }
  }

  if (note.length > 500) {
    return { status: "error", message: "La descrizione deve avere al massimo 500 caratteri." };
  }

  let proofPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PHOTO_BYTES) {
      return { status: "error", message: "La foto è troppo grande. Riprova." };
    }

    try {
      const normalized = await normalizePhoto(Buffer.from(await file.arrayBuffer()));
      proofPath = await uploadChallengeProof(normalized);
    } catch (uploadError) {
      console.error("[daily] proof upload failed", {
        message: uploadError instanceof Error ? uploadError.message : "unknown",
      });

      return {
        status: "error",
        message: "Non siamo riusciti a elaborare la foto. Prova con un’immagine JPEG o PNG.",
      };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_daily_challenge", {
    p_activity_id: activityId,
    p_value: value,
    p_note: note.length > 0 ? note : null,
    p_proof_path: proofPath,
  });

  if (error) {
    if (proofPath) {
      try {
        await deleteChallengeProof([proofPath]);
      } catch (cleanupError) {
        console.error("[daily] orphan proof cleanup failed", {
          message: cleanupError instanceof Error ? cleanupError.message : "unknown",
        });
      }
    }

    console.error("[daily] challenge completion failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("already completed")
        ? "Hai già completato questa sfida."
        : error.message.includes("closed")
          ? "La sfida del giorno è chiusa."
          : error.message.includes("required")
            ? "Serve un risultato o una prova per completare la sfida."
            : "Non siamo riusciti a inviare il completamento. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return { status: "saved", message: "Completamento inviato: è in attesa di revisione." };
}

export async function reviewChallengeCompletion(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const userId = String(formData.get("user_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!activityId || !userId || (decision !== "approve" && decision !== "reject")) {
    return { status: "error", message: "Revisione non valida. Ricarica la pagina." };
  }

  if (note.length > 500) {
    return { status: "error", message: "La nota deve avere al massimo 500 caratteri." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_daily_challenge", {
    p_activity_id: activityId,
    p_user_id: userId,
    p_approved: decision === "approve",
    p_note: note.length > 0 ? note : null,
  });

  if (error) {
    console.error("[daily] challenge review failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("already reviewed")
        ? "Questa proposta è già stata revisionata."
        : "Non siamo riusciti a registrare la revisione. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return {
    status: "saved",
    message: decision === "approve" ? "Completamento approvato." : "Completamento rifiutato.",
  };
}

export async function proposeMemeTemplate(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const file = formData.get("template");
  if (
    title.length < 5 ||
    title.length > 140 ||
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > MAX_PHOTO_BYTES
  ) {
    return { status: "error", message: "Servono un titolo e un’immagine valida." };
  }

  const identity = await getIdentity();
  if (!identity || identity.membership?.status !== "active") {
    return { status: "error", message: "Devi essere un membro del gruppo." };
  }

  let path: string;
  try {
    path = await uploadMemeTemplate(await normalizePhoto(Buffer.from(await file.arrayBuffer())));
  } catch {
    return { status: "error", message: "Non siamo riusciti a elaborare l’immagine." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_meme_template", {
    p_title: title,
    p_object_path: path,
  });
  if (error) {
    console.error("[daily] meme template submission failed", {
      code: error.code,
      message: error.message,
    });
    return { status: "error", message: "Non siamo riusciti a salvare il template." };
  }

  revalidatePlay();
  return { status: "saved", message: "Template aggiunto al pool." };
}

export async function submitDailyMeme(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  let rawCaptions: unknown;
  try {
    rawCaptions = JSON.parse(String(formData.get("captions") ?? "[]"));
  } catch {
    return { status: "error", message: "Controlla le didascalie del meme." };
  }
  const captions = normalizeCaptions(rawCaptions);

  if (!activityId || captions.length === 0) {
    return { status: "error", message: "Scrivi almeno una didascalia per il meme." };
  }

  const supabase = await createClient();
  const { data: templatePath, error: templateError } = await supabase.rpc(
    "get_meme_template_path",
    { p_activity_id: activityId },
  );
  if (templateError || !templatePath) {
    return { status: "error", message: "Template del meme non disponibile." };
  }

  let path: string;
  try {
    path = await uploadMemeSubmission(await renderMeme(templatePath, captions));
  } catch {
    return { status: "error", message: "Non siamo riusciti a creare il meme." };
  }

  const { error } = await supabase.rpc("submit_daily_meme", {
    p_activity_id: activityId,
    p_object_path: path,
    p_captions: captions,
  });
  if (error) {
    console.error("[daily] meme submission failed", {
      code: error.code,
      message: error.message,
    });
    return { status: "error", message: "Non siamo riusciti a salvare il meme." };
  }

  revalidatePath("/");
  revalidatePlay();
  return { status: "saved", message: "Meme inviato. Ora gli altri possono votarlo." };
}

export async function voteDailyMeme(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const memeId = String(formData.get("meme_id") ?? "");
  if (!activityId || !memeId) {
    return { status: "error", message: "Voto non valido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("vote_daily_meme", {
    p_activity_id: activityId,
    p_meme_id: memeId,
  });
  if (error) {
    console.error("[daily] meme vote failed", {
      code: error.code,
      message: error.message,
    });
    return {
      status: "error",
      message: error.message.includes("own meme")
        ? "Non puoi votare il tuo meme."
        : "Non siamo riusciti a registrare il voto.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  return { status: "saved", message: "Voto registrato. Puoi cambiarlo fino alla chiusura." };
}
