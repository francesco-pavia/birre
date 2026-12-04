"use server";

import { revalidatePath } from "next/cache";

import { messageForDataError } from "@/lib/auth/errors";
import { requireAdmin } from "@/lib/auth/identity";
import { getRequestOrigin } from "@/lib/auth/origin";
import { formatBirre } from "@/lib/scoring/format";
import { createClient } from "@/lib/supabase/server";

export type InvitationState = {
  status: "idle" | "error" | "created";
  message?: string;
  link?: string;
  email?: string | null;
};

export type MutationState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createIndividualInvitation(
  _previous: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  await requireAdmin();

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Inserisci un indirizzo email valido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_individual_invitation", {
    p_email: email,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  const origin = await getRequestOrigin();
  revalidatePath("/admin");

  return {
    status: "created",
    email,
    link: `${origin}/join/${data}`,
    message: "Invito personale creato. Copia il link e invialo alla persona.",
  };
}

export async function createSharedInvitation(): Promise<InvitationState> {
  await requireAdmin();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_shared_invitation");

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  const origin = await getRequestOrigin();
  revalidatePath("/admin");

  return {
    status: "created",
    email: null,
    link: `${origin}/join/${data}`,
    message: "Link condiviso creato. Chi lo riceve può entrare nel gruppo.",
  };
}

export async function revokeInvitation(
  _previous: MutationState,
  formData: FormData,
): Promise<MutationState> {
  await requireAdmin();

  const invitationId = String(formData.get("invitationId") ?? "");
  if (!UUID_PATTERN.test(invitationId)) {
    return { status: "error", message: "Invito non valido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invitation", {
    p_invitation_id: invitationId,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  return { status: "success", message: "Invito revocato." };
}

export async function setMemberRole(
  _previous: MutationState,
  formData: FormData,
): Promise<MutationState> {
  const identity = await requireAdmin();
  if (identity.membership.role !== "creator") {
    return { status: "error", message: "Solo il Mastro Birraio può modificare i ruoli." };
  }

  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "");

  if (!UUID_PATTERN.test(userId) || (role !== "admin" && role !== "member")) {
    return { status: "error", message: "Richiesta non valida." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_role", {
    p_user_id: userId,
    p_role: role,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  return { status: "success", message: "Ruolo aggiornato." };
}

/** Marks a promotion request as handled without deleting its history. */
export async function dismissAdminRoleRequest(
  _previous: MutationState,
  formData: FormData,
): Promise<MutationState> {
  await requireAdmin();

  const requesterId = String(formData.get("requesterId") ?? "");
  if (!UUID_PATTERN.test(requesterId)) {
    return { status: "error", message: "Richiesta non valida." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_admin_role_request", {
    p_requester_id: requesterId,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  return { status: "success", message: "Richiesta segnata come letta." };
}

export async function removeMember(
  _previous: MutationState,
  formData: FormData,
): Promise<MutationState> {
  const identity = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");

  if (!UUID_PATTERN.test(userId)) {
    return { status: "error", message: "Richiesta non valida." };
  }
  if (userId === identity.userId) {
    return { status: "error", message: "Non puoi rimuovere te stesso dal gruppo." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_user_id: userId });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  return { status: "success", message: "Membro rimosso." };
}

/** Adds or subtracts Birre for any active member, including the admin themselves. */
export async function adjustMemberBirre(
  _previous: MutationState,
  formData: FormData,
): Promise<MutationState> {
  await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  const rawAmount = String(formData.get("amount") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  if (!UUID_PATTERN.test(userId)) {
    return { status: "error", message: "Membro non valido." };
  }
  if (!/^-?\d+$/.test(rawAmount)) {
    return { status: "error", message: "Inserisci un numero intero di Birre." };
  }

  const amount = Number(rawAmount);
  if (!Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 1000000) {
    return { status: "error", message: "Quantità non valida." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_member_birre", {
    p_user_id: userId,
    p_amount: amount,
    p_note: note || null,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `${amount > 0 ? "Aggiunte" : "Sottratte"} ${formatBirre(Math.abs(amount))}.`,
  };
}

/** Called when an admin opens Gestione, to clear the review badge. */
export async function markAdminReviewsSeen(): Promise<void> {
  const identity = await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("section_reads").upsert({
    user_id: identity.userId,
    section: "admin",
    read_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[admin] review read marker failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }
  revalidatePath("/admin");
}
