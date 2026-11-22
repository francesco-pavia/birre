"use server";

import { normalizeInviteToken } from "@/lib/auth/invite-token";
import { getRequestOrigin } from "@/lib/auth/origin";
import { safeNextPath } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function requestMagicLink(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Inserisci un indirizzo email valido." };
  }

  const next = safeNextPath(String(formData.get("next") ?? ""));
  const invite = normalizeInviteToken(formData.get("invite"));
  const destination = invite ? `/onboarding?invite=${invite}` : next;

  const supabase = await createClient();
  const origin = await getRequestOrigin();

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // The email template appends token_hash and type to this URL. Verification
      // happens behind a user gesture on /auth/confirm, so it works even when
      // the link opens in a different browser or installed PWA.
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(destination)}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    // Server-side only: never echo the submitted address to the client.
    console.error("[auth] magic link request failed", {
      status: error.status,
      code: error.code,
      message: error.message,
      origin,
    });

    // Do not surface provider details or echo the submitted address.
    return {
      status: "error",
      message: "Non siamo riusciti a inviare il link. Riprova tra poco.",
    };
  }

  return { status: "sent" };
}
