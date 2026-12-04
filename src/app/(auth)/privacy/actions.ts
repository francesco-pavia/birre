"use server";

import { revalidatePath } from "next/cache";

import { messageForDataError } from "@/lib/auth/errors";
import { requireMember } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

export type AdminRoleRequestState = {
  status: "idle" | "error" | "success";
  message?: string;
};

/** Records an ask only: the Creator keeps the sole power to change roles. */
export async function requestAdminRole(
  _previous: AdminRoleRequestState,
  formData: FormData,
): Promise<AdminRoleRequestState> {
  await requireMember();

  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_admin_role_request", {
    p_note: note || null,
  });

  if (error) {
    return { status: "error", message: messageForDataError(error) };
  }

  revalidatePath("/admin");
  return {
    status: "success",
    message: "Richiesta inviata. Chi gestisce il gruppo la vedrà in Gestione.",
  };
}
