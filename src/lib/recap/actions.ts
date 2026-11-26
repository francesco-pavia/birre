"use server";

import { revalidatePath } from "next/cache";

import { requireMember } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

import type { RecapKind } from "./types";

const RECAP_KINDS: RecapKind[] = ["week", "season"];
const PERIOD_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Records that the signed-in member has finished one recap screen. */
export async function markRecapViewed(kind: RecapKind, periodKey: string): Promise<void> {
  if (!RECAP_KINDS.includes(kind) || !PERIOD_KEY.test(periodKey)) {
    throw new Error("Invalid recap marker");
  }

  const identity = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("recap_views").upsert(
    {
      user_id: identity.userId,
      kind,
      period_key: periodKey,
      viewed_at: new Date().toISOString(),
    },
    { ignoreDuplicates: true },
  );

  if (error) {
    console.error("[recap] unable to store viewed marker:", error.message);
    return;
  }

  revalidatePath("/", "layout");
}
