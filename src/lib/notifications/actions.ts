"use server";

import { revalidatePath } from "next/cache";

import { requireMember } from "@/lib/auth/identity";
import type { DailyActionState } from "@/lib/daily/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PushResult = { ok: boolean; message?: string };

const ok = (message: string): DailyActionState => ({ status: "saved", message });
const fail = (message: string): DailyActionState => ({ status: "error", message });

type SubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

const BASE64URL = /^[A-Za-z0-9_-]+$/;

/** Validate the browser subscription at the server boundary. */
function parseSubscription(raw: string): SubscriptionInput | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;

  const record = value as Record<string, unknown>;
  const { endpoint, keys } = record;
  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("https://") ||
    endpoint.length > 2000
  ) {
    return null;
  }
  if (typeof keys !== "object" || keys === null) return null;

  const keyRecord = keys as Record<string, unknown>;
  const { p256dh, auth } = keyRecord;
  if (
    typeof p256dh !== "string" ||
    p256dh.length < 1 ||
    p256dh.length > 512 ||
    !BASE64URL.test(p256dh) ||
    typeof auth !== "string" ||
    auth.length < 1 ||
    auth.length > 256 ||
    !BASE64URL.test(auth)
  ) {
    return null;
  }

  return { endpoint, keys: { p256dh, auth } };
}

export async function saveNotificationPreferences(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const identity = await requireMember();
  const enabled = (name: string) => formData.get(name) === "on";
  const values = {
    games: enabled("games"),
    events: enabled("events"),
    season: enabled("season"),
    week: enabled("week"),
  };

  const supabase = await createClient();
  const { error } = await supabase.from("notification_preferences").upsert({
    user_id: identity.userId,
    ...values,
    updated_at: new Date().toISOString(),
  });

  if (error) return fail("Non siamo riusciti a salvare le preferenze. Riprova.");

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  return ok("Preferenze notifiche salvate.");
}

export async function savePushSubscription(rawSubscription: string): Promise<PushResult> {
  const identity = await requireMember();
  const subscription = parseSubscription(rawSubscription);
  if (!subscription) {
    return { ok: false, message: "Sottoscrizione non valida. Riprova." };
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const secret = process.env.PUSH_CRON_SECRET;
  if (!origin || !secret || secret.length < 16) {
    return {
      ok: false,
      message: "Notifiche non configurate: contatta chi gestisce l’app.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").upsert({
    user_id: identity.userId,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  });
  if (error) {
    return { ok: false, message: "Non siamo riusciti ad attivare le notifiche." };
  }

  // The scheduled sender reads the origin and shared secret from this row.
  const admin = createAdminClient();
  const { error: configError } = await admin.from("push_delivery_config").upsert({
    id: true,
    origin,
    secret,
    enabled: true,
    updated_at: new Date().toISOString(),
  });
  if (configError) {
    return { ok: false, message: "Non siamo riusciti a configurare l’invio." };
  }

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  return { ok: true, message: "Notifiche attive su questo dispositivo." };
}

export async function removePushSubscription(): Promise<PushResult> {
  const identity = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", identity.userId);

  if (error) {
    return { ok: false, message: "Non siamo riusciti a disattivare le notifiche." };
  }

  revalidatePath("/profile");
  revalidatePath("/profile/impostazioni");
  return { ok: true, message: "Notifiche disattivate su questo dispositivo." };
}
