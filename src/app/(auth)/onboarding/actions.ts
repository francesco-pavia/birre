"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { messageForDataError } from "@/lib/auth/errors";
import { creatorExists, requireIdentity } from "@/lib/auth/identity";
import { normalizeInviteToken } from "@/lib/auth/invite-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type OnboardingState = {
  status: "idle" | "error";
  message?: string;
};

function cleanDisplayName(value: FormDataEntryValue | null): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

export async function completeOnboarding(
  _previous: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const identity = await requireIdentity();
  const displayName = cleanDisplayName(formData.get("displayName"));
  const bio = String(formData.get("bio") ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 500);

  if (displayName.length < 1 || displayName.length > 50) {
    return {
      status: "error",
      message: "Il nome visualizzato deve avere tra 1 e 50 caratteri.",
    };
  }

  const creatorEmail = process.env.CREATOR_EMAIL?.trim().toLowerCase();
  const userEmail = identity.email?.trim().toLowerCase();
  const matchesCreatorEmail = Boolean(creatorEmail && userEmail && userEmail === creatorEmail);
  const canBootstrapCreator = matchesCreatorEmail && !(await creatorExists());

  if (canBootstrapCreator) {
    const admin = createAdminClient();
    const { error } = await admin.rpc("bootstrap_creator", {
      p_user_id: identity.userId,
      p_display_name: displayName,
      p_bio: bio.length > 0 ? bio : null,
    });

    if (error) {
      return { status: "error", message: messageForDataError(error) };
    }
  } else {
    const token = normalizeInviteToken(formData.get("invite"));

    if (!token) {
      return {
        status: "error",
        message: "Serve un invito valido per entrare nel gruppo.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("complete_onboarding", {
      p_invitation_token: token,
      p_display_name: displayName,
      p_bio: bio.length > 0 ? bio : null,
    });

    if (error) {
      return { status: "error", message: messageForDataError(error) };
    }
  }

  revalidatePath("/", "layout");
  redirect("/");
}
