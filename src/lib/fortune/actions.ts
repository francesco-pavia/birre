"use server";

import { revalidatePath } from "next/cache";

import { parseFortuneResult } from "@/lib/fortune/parse";
import type { FortuneResult } from "@/lib/fortune/types";
import { revalidatePlay } from "@/lib/play/revalidation";
import { createClient } from "@/lib/supabase/server";

export type FortuneActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "saved"; result: FortuneResult };

/** Spins the wheel. No outcome, probability or amount is accepted from the client. */
export async function spinFortuneWheel(): Promise<FortuneActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("spin_daily_wheel");

  if (error) {
    console.error("[fortune] spin failed", { code: error.code, message: error.message });
    return {
      status: "error",
      message: error.message.includes("Giro giornaliero")
        ? "Hai già girato la ruota nelle ultime 24 ore."
        : "Non siamo riusciti a girare la ruota. Riprova tra poco.",
    };
  }

  const result = parseFortuneResult(data);
  if (!result) {
    console.error("[fortune] unexpected RPC payload");
    return {
      status: "error",
      message: "Il risultato della ruota non è valido. Riprova tra poco.",
    };
  }

  revalidatePath("/");
  revalidatePath("/ruota");
  revalidatePlay();

  return { status: "saved", result };
}
