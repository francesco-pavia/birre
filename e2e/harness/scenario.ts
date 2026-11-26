import type { SupabaseClient } from "@supabase/supabase-js";

import { createBot, deleteBots, type Bot } from "./bots";
import { rawServiceClient, serviceClient, type Db } from "./env";

const LABELS = [
  "QA Mastro",
  "QA Birra",
  "QA Salsiccia",
  "QA Griglia",
  "QA Boccale",
  "QA Tappo",
  "QA Spina",
  "QA Schiuma",
];

export type Harness = {
  db: Db;
  raw: SupabaseClient;
  runId: string;
  adminBot: Bot;
  members: Bot[];
  bots: Bot[];
  label: (index: number) => string;
  cleanup: () => Promise<void>;
};

/** Creates one admin bot and `memberCount` member bots on the local stack. */
export async function createHarness(memberCount = 4): Promise<Harness> {
  const db = serviceClient();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const bots: Bot[] = [];
  // Unique display names keep UI assertions scoped to this harness even when
  // earlier scenarios left pending reviews in the shared local database.
  const label = (index: number): string => `${LABELS[index % LABELS.length]}-${runId.slice(-6)}`;

  try {
    const adminBot = await createBot(db, runId, 0, `QA Admin-${runId.slice(-6)}`, "admin");
    bots.push(adminBot);

    const members: Bot[] = [];
    for (let index = 0; index < memberCount; index += 1) {
      members.push(await createBot(db, runId, index + 1, label(index), "member"));
    }
    bots.push(...members);

    return {
      db,
      raw: rawServiceClient(),
      runId,
      adminBot,
      members,
      bots,
      label,
      cleanup: () => deleteBots(db, bots),
    };
  } catch (error) {
    await deleteBots(db, bots);
    throw error;
  }
}

/** Gives every bot a starting balance through the admin bot's trusted RPC. */
export async function fundBots(harness: Harness, amount: number): Promise<void> {
  for (const bot of harness.bots) {
    const { error } = await harness.adminBot.client.rpc("adjust_member_birre", {
      p_user_id: bot.id,
      p_amount: amount,
      p_note: "QA initial balance",
    });
    if (error) throw error;
  }
}

export async function teamOf(weekId: string, userId: string, db: Db): Promise<"birre" | "salsicce"> {
  const result = await db
    .from("team_assignments")
    .select("team")
    .eq("team_week_id", weekId)
    .eq("user_id", userId)
    .single();
  if (result.error) throw result.error;
  return result.data.team;
}

export async function membersOfTeam(
  weekId: string,
  team: "birre" | "salsicce",
  db: Db,
): Promise<string[]> {
  const result = await db
    .from("team_assignments")
    .select("user_id")
    .eq("team_week_id", weekId)
    .eq("team", team);
  if (result.error) throw result.error;
  return (result.data ?? []).map((row) => row.user_id);
}

/** Finds a bot from this harness that is assigned to the requested team. */
export async function harnessMemberOfTeam(
  harness: Harness,
  weekId: string,
  team: "birre" | "salsicce",
): Promise<Bot | undefined> {
  const ids = await membersOfTeam(weekId, team, harness.db);
  const ours = new Set(harness.bots.map((bot) => bot.id));
  const assigned = ids.find((id) => ours.has(id));
  return assigned ? harness.bots.find((bot) => bot.id === assigned) : undefined;
}
