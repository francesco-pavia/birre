"use server";

import { revalidatePath } from "next/cache";

import { revalidatePlay } from "@/lib/play/revalidation";

import type { DailyActionState } from "@/lib/daily/actions";
import {
  MAX_PHOTO_BYTES,
  deleteChallengeProof,
  normalizePhoto,
  uploadChallengeProof,
} from "@/lib/daily/photos";
import { createClient } from "@/lib/supabase/server";
import type {
  ChallengeEvidence,
  ChallengeForm,
  TeamChallengeType,
  TeamName,
} from "@/lib/supabase/database.types";

/** A weekly team submission is only accepted with a real photo proof. */
async function uploadRequiredProof(
  file: FormDataEntryValue | null,
): Promise<{ path: string | null; error?: string }> {
  if (!(file instanceof File) || file.size === 0) {
    return { path: null, error: "La foto è obbligatoria." };
  }

  if (file.size > MAX_PHOTO_BYTES) {
    return { path: null, error: "La foto è troppo grande. Riprova." };
  }

  try {
    const normalized = await normalizePhoto(Buffer.from(await file.arrayBuffer()));
    return { path: await uploadChallengeProof(normalized) };
  } catch (uploadError) {
    console.error("[team] proof upload failed", {
      message: uploadError instanceof Error ? uploadError.message : "unknown",
    });

    return {
      path: null,
      error: "Non siamo riusciti a elaborare la foto. Prova con un’immagine JPEG o PNG.",
    };
  }
}

export async function proposeTeamChallenge(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const kind = String(formData.get("kind") ?? "");
  const objective = String(formData.get("objective") ?? "").trim();
  const form = String(formData.get("form") ?? "") as ChallengeForm;
  const evidence = String(formData.get("evidence") ?? "") as ChallengeEvidence;
  const unit = String(formData.get("unit") ?? "").trim();
  const targetRaw = String(formData.get("target") ?? "").trim();
  const requireAll = formData.get("require_all") === "on";

  if (kind !== "head_to_head" && kind !== "within_team") {
    return { status: "error", message: "Scegli il tipo di sfida." };
  }

  if (objective.length < 5 || objective.length > 140) {
    return {
      status: "error",
      message: "L’obiettivo deve avere tra 5 e 140 caratteri.",
    };
  }

  if (form !== "numeric" && form !== "task") {
    return { status: "error", message: "Scegli il tipo di obiettivo." };
  }

  if (evidence !== "numeric_result" && evidence !== "proof") {
    return { status: "error", message: "Scegli come si dimostra il risultato." };
  }

  if (kind === "head_to_head" && (form !== "numeric" || evidence !== "numeric_result")) {
    return {
      status: "error",
      message: "Il testa a testa confronta un risultato numerico tra le due squadre.",
    };
  }

  let target: number | null = null;
  if (form === "numeric") {
    target = Number(targetRaw);
    if (!unit || unit.length > 20) {
      return { status: "error", message: "Indica un’unità di misura (max 20 caratteri)." };
    }
    if (kind === "within_team" && (!Number.isFinite(target) || target <= 0)) {
      return { status: "error", message: "Indica un obiettivo numerico maggiore di zero." };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_team_challenge", {
    p_kind: kind as TeamChallengeType,
    p_objective: objective,
    p_form: form,
    p_evidence: evidence,
    p_unit: form === "numeric" ? unit : null,
    p_target: form === "numeric" && kind === "within_team" ? target : null,
    p_require_all_members: requireAll,
  });

  if (error) {
    console.error("[team] challenge proposal failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere la sfida al pool. Riprova.",
    };
  }

  revalidatePlay();

  return { status: "saved", message: "Sfida aggiunta al pool di squadra." };
}

export async function submitTeamResult(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const weekId = String(formData.get("week_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const valueRaw = String(formData.get("value") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const file = formData.get("proof");

  if (!weekId || (kind !== "head_to_head" && kind !== "within_team")) {
    return { status: "error", message: "Sfida non valida. Ricarica la pagina." };
  }

  if (note.length > 500) {
    return { status: "error", message: "La descrizione deve avere al massimo 500 caratteri." };
  }

  let value: number | null = null;
  if (valueRaw.length > 0) {
    value = Number(valueRaw);
    if (!Number.isFinite(value) || value < 0) {
      return { status: "error", message: "Il risultato deve essere un numero positivo." };
    }
  }

  const { path: proofPath, error: proofError } = await uploadRequiredProof(file);
  if (!proofPath) {
    return {
      status: "error",
      message: proofError ?? "La foto è obbligatoria.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_team_result", {
    p_team_week_id: weekId,
    p_kind: kind as TeamChallengeType,
    p_result_value: value,
    p_note: note.length > 0 ? note : null,
    p_proof_path: proofPath,
  });

  if (error) {
    if (proofPath) {
      try {
        await deleteChallengeProof([proofPath]);
      } catch (cleanupError) {
        console.error("[team] orphan proof cleanup failed", {
          message: cleanupError instanceof Error ? cleanupError.message : "unknown",
        });
      }
    }

    console.error("[team] result submission failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("already approved")
        ? "Il risultato della squadra è già stato approvato."
        : error.message.includes("closed")
          ? "La settimana di squadra è chiusa."
          : error.message.includes("Photo proof")
            ? "La foto è obbligatoria."
            : error.message.includes("numeric result")
              ? "Serve un risultato numerico per la squadra."
              : "Non siamo riusciti a inviare il risultato. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return { status: "saved", message: "Risultato inviato: è in attesa di revisione." };
}

export async function reviewTeamChallenge(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const weekId = String(formData.get("week_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const team = String(formData.get("team") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (
    !weekId ||
    (kind !== "head_to_head" && kind !== "within_team") ||
    (team !== "birre" && team !== "salsicce") ||
    (decision !== "approve" && decision !== "reject")
  ) {
    return { status: "error", message: "Revisione non valida. Ricarica la pagina." };
  }

  if (note.length > 500) {
    return { status: "error", message: "La nota deve avere al massimo 500 caratteri." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_team_challenge", {
    p_team_week_id: weekId,
    p_kind: kind as TeamChallengeType,
    p_team: team as TeamName,
    p_approved: decision === "approve",
    p_note: note.length > 0 ? note : null,
  });

  if (error) {
    console.error("[team] review failed", { code: error.code, message: error.message });

    return {
      status: "error",
      message: error.message.includes("already reviewed")
        ? "Questo risultato è già stato revisionato."
        : error.message.includes("closed")
          ? "La settimana è chiusa: la revisione non è più possibile."
          : "Non siamo riusciti a registrare la revisione. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return {
    status: "saved",
    message: decision === "approve" ? "Risultato approvato." : "Risultato rifiutato.",
  };
}

export async function submitTeamContribution(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const weekId = String(formData.get("week_id") ?? "");
  const valueRaw = String(formData.get("value") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!weekId) return { status: "error", message: "Settimana non valida. Ricarica la pagina." };

  const value = Number(valueRaw);
  if (!Number.isFinite(value) || value <= 0) {
    return { status: "error", message: "Inserisci un valore maggiore di zero." };
  }

  if (note.length > 500) {
    return { status: "error", message: "La nota deve avere al massimo 500 caratteri." };
  }

  const { path: proofPath, error: proofError } = await uploadRequiredProof(
    formData.get("proof"),
  );
  if (!proofPath) {
    return {
      status: "error",
      message: proofError ?? "La foto è obbligatoria.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_team_contribution", {
    p_team_week_id: weekId,
    p_value: value,
    p_note: note.length > 0 ? note : null,
    p_proof_path: proofPath,
  });

  if (error) {
    try {
      await deleteChallengeProof([proofPath]);
    } catch (cleanupError) {
      console.error("[team] orphan proof cleanup failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }

    console.error("[team] contribution failed", { code: error.code, message: error.message });

    return {
      status: "error",
      message: error.message.includes("closed")
        ? "La settimana di squadra è chiusa."
        : error.message.includes("assigned")
          ? "Non hai un’assegnazione per questa settimana."
          : error.message.includes("Photo proof")
            ? "La foto è obbligatoria."
            : "Non siamo riusciti a registrare il contributo. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return { status: "saved", message: "Contributo inviato: è in attesa di revisione." };
}

export async function reviewTeamContribution(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const contributionId = String(formData.get("contribution_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!contributionId || (decision !== "approve" && decision !== "reject")) {
    return { status: "error", message: "Revisione non valida. Ricarica la pagina." };
  }

  if (note.length > 500) {
    return { status: "error", message: "La nota deve avere al massimo 500 caratteri." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_team_contribution", {
    p_contribution_id: contributionId,
    p_approved: decision === "approve",
    p_note: note.length > 0 ? note : null,
  });

  if (error) {
    console.error("[team] contribution review failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("already reviewed")
        ? "Questo contributo è già stato revisionato."
        : error.message.includes("closed")
          ? "La settimana è chiusa: la revisione non è più possibile."
          : "Non siamo riusciti a registrare la revisione. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePlay();
  revalidatePath("/admin");

  return {
    status: "saved",
    message: decision === "approve" ? "Contributo approvato." : "Contributo rifiutato.",
  };
}
