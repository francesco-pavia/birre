"use server";

import { revalidatePath } from "next/cache";

import { revalidatePlay } from "@/lib/play/revalidation";

import type { DailyActionState } from "@/lib/daily/actions";
import { createClient } from "@/lib/supabase/server";

function ok(message: string): DailyActionState {
  return { status: "saved", message };
}

function fail(message: string): DailyActionState {
  return { status: "error", message };
}

function report(error: { code?: string; message: string }, fallback: string): DailyActionState {
  console.error("[pool] action failed", { code: error.code, message: error.message });

  if (error.message.includes("locked") || error.message.includes("already been drawn")) {
    return fail("Questa proposta è già stata sorteggiata e non si può più modificare.");
  }
  if (error.message.includes("Only withdrawn entries")) {
    return fail("Puoi eliminare definitivamente solo le proposte ritirate.");
  }
  if (error.message.includes("withdrawn")) {
    return fail("Questa proposta è già stata ritirata.");
  }
  if (error.message.includes("Photo entries")) {
    return fail("Per una foto, ritira la proposta e inviane una nuova con la nuova data.");
  }
  return fail(fallback);
}

export async function editPoolEntry(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const id = String(formData.get("entry_id") ?? "");
  const source = String(formData.get("source") ?? "");
  const label = String(formData.get("label") ?? "").trim();

  if (!id || label.length < 5) return fail("Inserisci un obiettivo di almeno 5 caratteri.");

  const supabase = await createClient();

  if (source === "team") {
    const form = String(formData.get("form") ?? "");
    const unit = String(formData.get("unit") ?? "").trim();
    const targetRaw = String(formData.get("target") ?? "").trim();
    const target = targetRaw.length > 0 ? Number(targetRaw) : null;
    const requireAll = formData.get("require_all") === "on";

    const { error } = await supabase.rpc("edit_team_pool_entry", {
      p_entry_id: id,
      p_objective: label,
      p_unit: form === "task" ? null : unit,
      p_target: form === "task" ? null : target,
      p_require_all_members: form === "task" ? requireAll : false,
    });

    if (error) return report(error, "Non siamo riusciti a salvare la modifica. Riprova.");
  } else if (source === "daily") {
    const kind = String(formData.get("kind") ?? "");
    const options = [1, 2, 3]
      .map((slot) => String(formData.get(`option_${slot}`) ?? "").trim())
      .filter(Boolean);

    if (kind === "poll" && options.length < 2) {
      return fail("Un sondaggio richiede almeno due opzioni.");
    }

    const form = String(formData.get("form") ?? "task");
    const unit = String(formData.get("unit") ?? "").trim();
    const targetRaw = String(formData.get("target") ?? "").trim();
    const reward = Number(formData.get("reward") ?? 0);

    const { error } = await supabase.rpc("edit_daily_pool_entry", {
      p_entry_id: id,
      p_title: label,
      p_options: kind === "poll" ? options : null,
      p_objective: label,
      p_unit: kind === "custom" && form === "numeric" ? unit : null,
      p_target: kind === "custom" && form === "numeric" && targetRaw
        ? Number(targetRaw)
        : null,
      p_reward: kind === "custom" ? reward : null,
    });

    if (error) return report(error, "Non siamo riusciti a salvare la modifica. Riprova.");
  } else {
    return fail("Tipo di proposta non valido.");
  }

  revalidatePlay();
  revalidatePath("/admin");
  return ok("Proposta aggiornata.");
}

export async function withdrawPoolEntry(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const id = String(formData.get("entry_id") ?? "");
  const source = String(formData.get("source") ?? "");
  const asAdmin = formData.get("as_admin") === "on";

  if (!id || (source !== "daily" && source !== "team")) {
    return fail("Proposta non valida.");
  }

  const supabase = await createClient();
  const name =
    source === "daily"
      ? asAdmin
        ? "admin_withdraw_daily_pool_entry"
        : "withdraw_daily_pool_entry"
      : asAdmin
        ? "admin_withdraw_team_pool_entry"
        : "withdraw_team_pool_entry";

  const { error } = await supabase.rpc(name, { p_entry_id: id });
  if (error) return report(error, "Non siamo riusciti a ritirare la proposta. Riprova.");

  revalidatePlay();
  revalidatePath("/admin");
  return ok(asAdmin ? "Proposta rimossa dal pool." : "Proposta ritirata.");
}

/** Permanently deletes a withdrawn proposal for an administrator. */
export async function erasePoolEntry(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const id = String(formData.get("entry_id") ?? "");
  const source = String(formData.get("source") ?? "");

  if (!id || (source !== "daily" && source !== "team")) {
    return fail("Proposta non valida.");
  }

  const supabase = await createClient();

  const { error } = await supabase.rpc("admin_erase_pool_entry", {
    p_entry_id: id,
    p_source: source,
  });
  if (error) return report(error, "Non siamo riusciti a eliminare la proposta. Riprova.");

  revalidatePlay();
  revalidatePath("/admin");
  return ok("Proposta eliminata definitivamente.");
}
