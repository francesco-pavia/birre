"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type BirreUpSubmitResult =
  | {
      ok: true;
      result: {
        runId: string;
        maxAltitude: number;
        durationMs: number;
        salsicce: number;
        falls: number;
        zonesCompleted: number;
        personalRecord: boolean;
        birreAwarded: number;
        duplicate: boolean;
      };
    }
  | { ok: false; error: string };

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Saves a Solo run and lets the database decide zones, records and rewards. */
export async function submitBirreUpRun(input: {
  clientRunId: string;
  maxAltitude: number;
  durationMs: number;
  salsicce: number;
  falls: number;
}): Promise<BirreUpSubmitResult> {
  const { clientRunId, maxAltitude, durationMs, salsicce, falls } = input;
  if (
    !isUuid(clientRunId) ||
    !Number.isFinite(maxAltitude) ||
    !Number.isFinite(durationMs) ||
    !Number.isFinite(salsicce) ||
    !Number.isFinite(falls) ||
    maxAltitude < 0 ||
    maxAltitude > 365 ||
    durationMs < 1000 ||
    durationMs > 86400000 ||
    salsicce < 0 ||
    salsicce > 120 ||
    falls < 0 ||
    falls > 10000
  ) {
    return { ok: false, error: "Risultato della corsa non valido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_birre_up_run", {
    p_client_run_id: clientRunId,
    p_max_altitude: Math.round(maxAltitude),
    p_duration_ms: Math.round(durationMs),
    p_salsicce: Math.round(salsicce),
    p_falls: Math.round(falls),
  });

  if (error) {
    console.error("[birre-up] submit failed", error.message);
    return { ok: false, error: "Impossibile salvare la corsa. Riprova." };
  }
  if (!data || typeof data !== "object") {
    return { ok: false, error: "Risposta del server non valida." };
  }

  const row = data as Record<string, unknown>;
  revalidatePath("/play/birre-up");
  revalidatePath("/ranking");
  revalidatePath("/");
  revalidatePath("/profile");

  return {
    ok: true,
    result: {
      runId: String(row.runId),
      maxAltitude: Number(row.maxAltitude),
      durationMs: Number(row.durationMs),
      salsicce: Number(row.salsicce),
      falls: Number(row.falls),
      zonesCompleted: Number(row.zonesCompleted),
      personalRecord: Boolean(row.personalRecord),
      birreAwarded: Number(row.birreAwarded),
      duplicate: Boolean(row.duplicate),
    },
  };
}
