"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type DailyActionState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

export async function voteDailyPoll(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const activityId = String(formData.get("activity_id") ?? "");
  const option = Number(formData.get("option"));

  if (
    !activityId ||
    !Number.isInteger(option) ||
    option < 0 ||
    option > 5
  ) {
    return { status: "error", message: "Voto non valido. Ricarica la pagina." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("vote_daily_poll", {
    p_activity_id: activityId,
    p_option_index: option,
  });

  if (error) {
    console.error("[daily] poll vote failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: error.message.includes("closed")
        ? "Il sondaggio è chiuso."
        : "Non siamo riusciti a registrare il voto. Riprova.",
    };
  }

  revalidatePath("/");
  revalidatePath("/play");

  return { status: "saved" };
}

export async function proposePoll(
  _previous: DailyActionState,
  formData: FormData,
): Promise<DailyActionState> {
  const question = String(formData.get("question") ?? "").trim();
  const options = [1, 2, 3]
    .map((slot) => String(formData.get(`option_${slot}`) ?? "").trim())
    .filter((option) => option.length > 0);

  if (question.length < 5) {
    return { status: "error", message: "Scrivi una domanda di almeno 5 caratteri." };
  }

  if (options.length < 2) {
    return { status: "error", message: "Servono almeno due opzioni." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_poll", {
    p_question: question,
    p_options: options,
  });

  if (error) {
    console.error("[daily] poll proposal failed", {
      code: error.code,
      message: error.message,
    });

    return {
      status: "error",
      message: "Non siamo riusciti ad aggiungere il sondaggio. Riprova.",
    };
  }

  revalidatePath("/play");

  return { status: "saved", message: "Sondaggio aggiunto al pool." };
}
