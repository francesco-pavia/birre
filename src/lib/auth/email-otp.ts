import type { EmailOtpType } from "@supabase/supabase-js";

/**
 * Email OTP types this application is willing to redeem. Keeping the list in
 * one place keeps the confirmation page, its server action, and the legacy
 * callback route in agreement about which links are accepted.
 */
export const EMAIL_OTP_TYPES = [
  "magiclink",
  "signup",
  "email",
  "invite",
  "recovery",
  "email_change",
] as const satisfies readonly EmailOtpType[];

export function isEmailOtpType(value: unknown): value is EmailOtpType {
  return (
    typeof value === "string" &&
    (EMAIL_OTP_TYPES as readonly string[]).includes(value)
  );
}
