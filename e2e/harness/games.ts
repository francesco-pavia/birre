import type { Bot } from "./bots";
import type { Db } from "./env";
import { ledger, type LedgerRow } from "./fixtures";

/** The listed invitees accept, then the creator starts the game. */
export async function acceptInvitesAndStart(
  invitees: Bot[],
  creator: Bot,
  gameId: string,
): Promise<void> {
  for (const bot of invitees) {
    const { error } = await bot.client.rpc("respond_game_invite", {
      p_game_id: gameId,
      p_accept: true,
    });
    if (error) throw error;
  }
  const started = await creator.client.rpc("start_game", { p_game_id: gameId });
  if (started.error) throw started.error;
}

/** Game payouts are recorded against ledger events, not against the game id. */
export async function gameLedger(db: Db, gameId: string, userId: string): Promise<LedgerRow[]> {
  const events = await db
    .from("game_ledger_events")
    .select("id")
    .eq("game_id", gameId)
    .eq("user_id", userId);
  if (events.error) throw events.error;

  const ids = (events.data ?? []).map((event) => event.id);
  if (ids.length === 0) return [];

  const rows = await ledger(db, userId);
  return rows.filter((row) => row.source_id !== null && ids.includes(row.source_id));
}

export async function gameNet(db: Db, gameId: string, userId: string): Promise<number> {
  return (await gameLedger(db, gameId, userId)).reduce((total, row) => total + row.amount, 0);
}
