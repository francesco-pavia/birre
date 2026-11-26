import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { acceptInvitesAndStart, gameNet } from "../harness/games";
import { createHarness, fundBots, type Harness } from "../harness/scenario";
import { autoRefundBet } from "../harness/time";

async function openBet(harness: Harness) {
  const [creator, first, second] = harness.members;
  const created = await creator.client.rpc("create_bet", {
    p_title: "QA bet",
    p_options: ["Birre", "Salsicce"],
    p_closes_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    p_invitees: [first.id, second.id],
    p_creator_plays: true,
  });
  expect(created.error).toBeNull();
  const gameId = unwrap(created);
  await acceptInvitesAndStart([first, second], creator, gameId);
  return { gameId, creator, first, second };
}

test.describe("Bet", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
    await fundBots(harness, 500);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("live odds follow the pool and the full pool is paid to winners", async () => {
    const { gameId, creator, first, second } = await openBet(harness);

    for (const [bot, option, stake] of [
      [creator, 0, 100],
      [first, 0, 100],
      [second, 1, 1],
    ] as const) {
      const placed = await bot.client.rpc("place_bet", {
        p_game_id: gameId,
        p_option: option,
        p_stake: stake,
      });
      expect(placed.error).toBeNull();
    }

    const odds = await first.client.rpc("get_bet_odds", { p_game_id: gameId });
    expect(odds.error).toBeNull();
    expect(unwrap(odds)[0].stake).toBe(200);
    expect(unwrap(odds)[1].stake).toBe(1);

    expect((await creator.client.rpc("close_bet", { p_game_id: gameId })).error).toBeNull();
    const resolved = await creator.client.rpc("record_bet_outcome", {
      p_game_id: gameId,
      p_option: 0,
      p_refund: false,
    });
    expect(resolved.error).toBeNull();

    const nets = await Promise.all(
      [creator, first, second].map((bot) => gameNet(harness.db, gameId, bot.id)),
    );
    expect(nets.reduce((total, net) => total + net, 0)).toBe(0);
    expect(nets[0]).toBeGreaterThanOrEqual(0);
    expect(nets[1]).toBeGreaterThanOrEqual(0);
    expect(nets[2]).toBe(-1);
  });

  test("an explicit refund decision returns every stake", async () => {
    const { gameId, creator, first, second } = await openBet(harness);
    for (const [bot, option] of [
      [creator, 0],
      [first, 1],
      [second, 1],
    ] as const) {
      const placed = await bot.client.rpc("place_bet", {
        p_game_id: gameId,
        p_option: option,
        p_stake: 40,
      });
      expect(placed.error).toBeNull();
    }

    expect((await creator.client.rpc("close_bet", { p_game_id: gameId })).error).toBeNull();
    const refunded = await creator.client.rpc("record_bet_outcome", {
      p_game_id: gameId,
      p_option: null,
      p_refund: true,
    });
    expect(refunded.error).toBeNull();

    for (const bot of [creator, first, second]) {
      expect(await gameNet(harness.db, gameId, bot.id)).toBe(0);
    }
    const game = await harness.db.from("special_games").select("refunded").eq("id", gameId).single();
    expect(unwrap(game).refunded).toBe(true);
  });

  test("a closed bet with no outcome is refunded after 24 hours", async () => {
    const { gameId, creator, first } = await openBet(harness);
    for (const bot of [creator, first]) {
      const placed = await bot.client.rpc("place_bet", {
        p_game_id: gameId,
        p_option: 0,
        p_stake: 30,
      });
      expect(placed.error).toBeNull();
    }
    expect((await creator.client.rpc("close_bet", { p_game_id: gameId })).error).toBeNull();

    await autoRefundBet(harness.raw, harness.adminBot, gameId);

    expect(await gameNet(harness.db, gameId, creator.id)).toBe(0);
    expect(await gameNet(harness.db, gameId, first.id)).toBe(0);
  });

  test("one bettor besides the creator is enough to resolve the bet", async () => {
    const { gameId, creator, first } = await openBet(harness);

    const creatorBet = await creator.client.rpc("place_bet", {
      p_game_id: gameId,
      p_option: 0,
      p_stake: 100,
    });
    expect(creatorBet.error).toBeNull();
    const otherBet = await first.client.rpc("place_bet", {
      p_game_id: gameId,
      p_option: 1,
      p_stake: 100,
    });
    expect(otherBet.error).toBeNull();

    expect((await creator.client.rpc("close_bet", { p_game_id: gameId })).error).toBeNull();
    const resolved = await creator.client.rpc("record_bet_outcome", {
      p_game_id: gameId,
      p_option: 1,
      p_refund: false,
    });
    expect(resolved.error).toBeNull();

    const game = await harness.db.from("special_games").select("refunded").eq("id", gameId).single();
    expect(unwrap(game).refunded).toBe(false);
    expect(await gameNet(harness.db, gameId, creator.id)).toBe(-100);
    expect(await gameNet(harness.db, gameId, first.id)).toBe(100);
  });
});
