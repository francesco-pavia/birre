import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { acceptInvitesAndStart, gameLedger } from "../harness/games";
import { createHarness, type Harness } from "../harness/scenario";

test.describe("Wheel", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("the winner receives newly credited Birre and no one else is charged", async () => {
    const [creator, first, second, third] = harness.members;
    const created = await creator.client.rpc("create_wheel", {
      p_title: "QA ruota",
      p_prize: 50,
      p_invitees: [first.id, second.id, third.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);
    await acceptInvitesAndStart([first, second, third], creator, gameId);

    const drawn = await creator.client.rpc("draw_wheel", { p_game_id: gameId });
    expect(drawn.error).toBeNull();
    const winner = unwrap(drawn);
    expect(typeof winner).toBe("string");

    const winnerBot = harness.bots.find((bot) => bot.id === winner);
    expect(winnerBot).toBeDefined();
    const rows = await gameLedger(harness.db, gameId, winner);
    expect(rows.reduce((total, row) => total + row.amount, 0)).toBe(50);
    expect(rows.some((row) => row.reason === "wheel_prize")).toBe(true);

    for (const bot of harness.bots.filter((bot) => bot.id !== winner)) {
      expect(await gameLedger(harness.db, gameId, bot.id)).toHaveLength(0);
    }
  });

  test("cancelling before the draw moves no Birre", async () => {
    const [creator, first] = harness.members;
    const created = await creator.client.rpc("create_wheel", {
      p_title: "QA ruota annullata",
      p_prize: 100,
      p_invitees: [first.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);

    const cancelled = await creator.client.rpc("cancel_game", { p_game_id: gameId });
    expect(cancelled.error).toBeNull();

    for (const bot of [creator, first]) {
      expect(await gameLedger(harness.db, gameId, bot.id)).toHaveLength(0);
    }
  });
});
