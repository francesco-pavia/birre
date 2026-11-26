import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { sumReason } from "../harness/fixtures";
import { acceptInvitesAndStart, gameLedger } from "../harness/games";
import { createHarness, fundBots, type Harness } from "../harness/scenario";

async function openImpostor(harness: Harness, prize = 60) {
  const [creator, first, second, third] = harness.members;
  const created = await creator.client.rpc("create_impostor", {
    p_title: "QA impostore",
    p_prize: prize,
    p_invitees: [first.id, second.id, third.id],
    p_creator_plays: true,
  });
  expect(created.error).toBeNull();
  const gameId = unwrap(created);
  await acceptInvitesAndStart([first, second, third], creator, gameId);

  const game = await harness.db
    .from("special_games")
    .select("impostor_id")
    .eq("id", gameId)
    .single();
  expect(game.error).toBeNull();
  return { gameId, creator, impostorId: unwrap(game).impostor_id as string };
}

async function voteAll(harness: Harness, gameId: string, target: string): Promise<void> {
  for (const bot of harness.members) {
    const vote = await bot.client.rpc("cast_impostor_vote", {
      p_game_id: gameId,
      p_target: target,
    });
    expect(vote.error).toBeNull();
  }
}

test.describe("Impostor", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
    await fundBots(harness, 200);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("a majority identifying the impostor splits the creator-funded prize", async () => {
    const { gameId, creator, impostorId } = await openImpostor(harness);
    await voteAll(harness, gameId, impostorId);

    const closed = await creator.client.rpc("close_impostor", { p_game_id: gameId });
    expect(closed.error).toBeNull();

    for (const bot of harness.members.filter((bot) => bot.id !== impostorId)) {
      expect(sumReason(await gameLedger(harness.db, gameId, bot.id), "impostor_prize")).toBe(20);
    }
    expect(sumReason(await gameLedger(harness.db, gameId, impostorId), "impostor_prize")).toBe(0);
    expect(
      sumReason(await gameLedger(harness.db, gameId, creator.id), "impostor_reserve"),
    ).toBe(-60);
  });

  test("a failed majority gives the whole prize to the impostor", async () => {
    const { gameId, creator, impostorId } = await openImpostor(harness);
    const innocent = harness.members.find((bot) => bot.id !== impostorId);
    if (!innocent) throw new Error("No innocent player found");
    await voteAll(harness, gameId, innocent.id);

    const closed = await creator.client.rpc("close_impostor", { p_game_id: gameId });
    expect(closed.error).toBeNull();

    expect(sumReason(await gameLedger(harness.db, gameId, impostorId), "impostor_prize")).toBe(60);
    expect(sumReason(await gameLedger(harness.db, gameId, innocent.id), "impostor_prize")).toBe(0);
  });

  test("an administrator voids a started game and the creator is refunded", async () => {
    const { gameId, impostorId } = await openImpostor(harness);
    const creator = harness.members[0];
    expect(sumReason(await gameLedger(harness.db, gameId, creator.id), "impostor_reserve")).toBe(-60);

    const voided = await harness.adminBot.client.rpc("void_game", { p_game_id: gameId });
    expect(voided.error).toBeNull();

    const refundRows = await gameLedger(harness.db, gameId, creator.id);
    expect(sumReason(refundRows, "impostor_refund")).toBe(60);
    expect(refundRows.reduce((total, row) => total + row.amount, 0)).toBe(0);
    expect(sumReason(await gameLedger(harness.db, gameId, impostorId), "impostor_prize")).toBe(0);
    const game = await harness.db.from("special_games").select("status").eq("id", gameId).single();
    expect(unwrap(game).status).toBe("voided");
  });
});
