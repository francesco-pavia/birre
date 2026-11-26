import type { SupabaseClient } from "@supabase/supabase-js";

import type { Bot } from "./bots";

const past = (hoursAgo: number): string =>
  new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();

async function assertNoError(result: { error: { message: string } | null }): Promise<void> {
  if (result.error) throw result.error;
}

/**
 * Moves the open daily activity's deadline into the past and lets the normal
 * member-facing maintenance path close it and draw the next activity.
 */
export async function closeDueActivity(db: SupabaseClient, bot: Bot): Promise<void> {
  await assertNoError(
    await db
      .from("daily_activities")
      .update({ closes_at: past(1 / 60) })
      .eq("status", "open"),
  );
  await assertNoError(await bot.client.rpc("ensure_daily_activity"));
}

/** Advances the current team week past its deadline, then runs the real finalizer. */
export async function finishCurrentWeek(db: SupabaseClient, bot: Bot): Promise<void> {
  await assertNoError(
    await db
      .from("team_weeks")
      .update({ ends_at: past(1 / 60) })
      .eq("status", "open"),
  );
  await assertNoError(await bot.client.rpc("process_due_team_weeks"));
}

/**
 * Seasons must end on the real last day of their month, so instead of editing
 * today's season we insert an already-finished one and close it through the
 * real maintenance function.
 */
export async function closeCurrentSeason(db: SupabaseClient, bot: Bot): Promise<void> {
  await assertNoError(
    await db.from("seasons").upsert(
      {
        month_start: "2020-01-01",
        month_end: "2020-01-31",
        status: "active",
        closed_at: null,
      },
      { onConflict: "month_start" },
    ),
  );
  await assertNoError(await bot.client.rpc("close_due_seasons"));
}

/** Expires pending invitations through the real sweep instead of writing status directly. */
export async function expireInvitations(db: SupabaseClient, bot: Bot, gameId: string): Promise<void> {
  await assertNoError(
    await db
      .from("game_invitations")
      .update({ expires_at: past(25) })
      .eq("game_id", gameId)
      .eq("status", "pending"),
  );
  await assertNoError(await bot.client.rpc("sweep_games"));
}

/** Simulates a bet that closed yesterday with no recorded outcome. */
export async function autoRefundBet(db: SupabaseClient, bot: Bot, gameId: string): Promise<void> {
  await assertNoError(
    await db
      .from("special_games")
      .update({ closed_at: past(25) })
      .eq("id", gameId)
      .eq("status", "closed"),
  );
  await assertNoError(await bot.client.rpc("sweep_games"));
}
