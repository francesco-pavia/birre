"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin, requireMember } from "@/lib/auth/identity";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { getJournalGenerator, isAiConfigured } from "./ai";
import { currentZurichWeekStart, loadJournalInput } from "./weekly-data";
import type { CronacheActionState } from "./types";

const INITIAL: CronacheActionState = { status: "idle", message: "" };

function done(message: string): CronacheActionState {
  revalidatePath("/");
  revalidatePath("/cronache");
  revalidatePath("/admin");
  return { status: "success", message };
}

function failed(cause: unknown, fallback: string): CronacheActionState {
  console.error("[cronache] action failed", cause);
  const detail = cause instanceof Error ? cause.message : "errore sconosciuto";
  return { status: "error", message: `${fallback} (${detail})` };
}

/** Called when a member opens /cronache, to clear the journal icon badge. */
export async function markCronacheSeen(): Promise<void> {
  const identity = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("section_reads").upsert({
    user_id: identity.userId,
    section: "cronache",
    read_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[cronache] read marker failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }
  revalidatePath("/");
}

/** Generate a draft for one specific week using the configured adapter. */
export async function generateCronacheForWeek(
  weekStart: string,
  trusted = false,
): Promise<CronacheActionState> {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new Error("Settimana non valida");
    const input = await loadJournalInput(weekStart);
    const generated = await getJournalGenerator().generate(input);
    const { error } = trusted
      ? await createAdminClient().rpc("save_cronache_draft_trusted", {
          p_week_start: weekStart,
          p_content: generated.content,
          p_generator: generated.generator,
          p_model: generated.model ?? "",
          p_prompt_version: generated.promptVersion,
        })
      : await (await createClient()).rpc("save_cronache_draft", {
          p_week_start: weekStart,
          p_content: generated.content,
          p_generator: generated.generator,
          p_model: generated.model ?? "",
          p_prompt_version: generated.promptVersion,
        });
    if (error) throw error;
    return done(
      isAiConfigured()
        ? "Bozza della settimana generata con il generatore AI."
        : "Bozza dimostrativa generata: il generatore AI non è ancora configurato.",
    );
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a generare la bozza.");
  }
}

/** Generates a draft for the current week-to-date using the configured adapter. */
export async function generateCronacheDraft(
  _previous: CronacheActionState = INITIAL,
): Promise<CronacheActionState> {
  try {
    void _previous;
    await requireAdmin();
    return await generateCronacheForWeek(currentZurichWeekStart());
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a generare la bozza.");
  }
}

let deliveryConfigSynced = false;

/** Publish the app origin and cron secret for pg_cron when AI is configured. */
export async function syncCronacheDeliveryConfig(): Promise<void> {
  if (deliveryConfigSynced) return;
  deliveryConfigSynced = true;

  const baseUrl = process.env.CRONACHE_AI_BASE_URL;
  const apiKey = process.env.CRONACHE_AI_API_KEY;
  const model = process.env.CRONACHE_AI_MODEL;
  const secret = process.env.CRONACHE_CRON_SECRET;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  const admin = createAdminClient();
  if (!baseUrl || !apiKey || !model || !secret || secret.length < 16 || !siteUrl) {
    const { error } = await admin.from("cronache_delivery_config").delete().eq("id", true);
    if (error) console.error("[cronache] delivery config cleanup failed", error.message);
    return;
  }

  let origin: string;
  try {
    origin = new URL(siteUrl).origin;
  } catch {
    console.error("[cronache] invalid NEXT_PUBLIC_SITE_URL for delivery config");
    return;
  }

  const { error } = await admin.from("cronache_delivery_config").upsert({
    id: true,
    origin,
    secret,
    enabled: true,
    updated_at: new Date().toISOString(),
  });
  if (error) console.error("[cronache] delivery config sync failed", error.message);
}

/** Save an admin's edits to an unpublished journal draft. */
export async function saveCronacheContent(
  _previous: CronacheActionState = INITIAL,
  formData: FormData,
): Promise<CronacheActionState> {
  try {
    void _previous;
    await requireAdmin();
    const weekStart = String(formData.get("week_start") ?? "");
    const content = String(formData.get("content") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new Error("Settimana non valida");
    if (content.trim().length < 1 || content.length > 12000) {
      throw new Error("Testo non valido");
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("update_cronache_draft_content", {
      p_week_start: weekStart,
      p_content: content,
    });
    if (error) throw error;
    return done("Bozza aggiornata.");
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a salvare la bozza.");
  }
}

export async function publishCronache(
  _previous: CronacheActionState = INITIAL,
  formData: FormData,
): Promise<CronacheActionState> {
  try {
    void _previous;
    await requireAdmin();
    const weekStart = String(formData.get("week_start") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new Error("Settimana non valida");
    const supabase = await createClient();
    const { error } = await supabase.rpc("publish_cronache", { p_week_start: weekStart });
    if (error) throw error;
    return done("Cronaca pubblicata per tutti i membri.");
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a pubblicare la cronaca.");
  }
}

export async function discardCronache(
  _previous: CronacheActionState = INITIAL,
  formData: FormData,
): Promise<CronacheActionState> {
  try {
    void _previous;
    await requireAdmin();
    const weekStart = String(formData.get("week_start") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new Error("Settimana non valida");
    const supabase = await createClient();
    const { error } = await supabase.rpc("discard_cronache", { p_week_start: weekStart });
    if (error) throw error;
    return done("Bozza eliminata.");
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a eliminare la bozza.");
  }
}

/** One-time cleanup used when a real AI provider replaces the demo generator. */
export async function removeDemoCronache(
  _previous: CronacheActionState = INITIAL,
): Promise<CronacheActionState> {
  try {
    void _previous;
    await requireAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("remove_demo_cronache");
    if (error) throw error;
    return done(`${data ?? 0} cronache dimostrative rimosse.`);
  } catch (cause) {
    return failed(cause, "Non siamo riusciti a rimuovere le cronache dimostrative.");
  }
}
