"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { isEmailOtpType } from "@/lib/auth/email-otp";
import { safeNextPath } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

/**
 * Consumes an email link token only after a user gesture. The email link points
 * at the confirmation page, so link scanners and prefetchers cannot spend the
 * one-time token. Verification uses the token hash instead of a PKCE code, so
 * the link also works when it opens in a different browser or installed PWA.
 */
export async function confirmEmailLink(formData: FormData) {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = String(formData.get("type") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""));

  if (!tokenHash || !isEmailOtpType(type)) {
    redirect("/login?error=link");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: type as EmailOtpType,
  });

  if (error) {
    console.error("[auth] email link confirmation failed", {
      type,
      status: error.status,
      code: error.code,
    });
    redirect("/login?error=link");
  }

  redirect(next);
}
