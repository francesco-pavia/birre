import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { sumReason } from "../harness/fixtures";
import { acceptInvitesAndStart, gameLedger } from "../harness/games";
import { createHarness, type Harness } from "../harness/scenario";

test.describe("Babbo Natale segreto", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("correct guesses are revealed and paid only when the creator ends the game", async () => {
    const [creator, first, second, third] = harness.members;
    const created = await creator.client.rpc("create_secret_santa", {
      p_title: "QA Natale",
      p_invitees: [first.id, second.id, third.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);
    await acceptInvitesAndStart([first, second, third], creator, gameId);

    for (const [giver, recipient] of [
      [creator, first],
      [first, second],
      [second, third],
      [third, creator],
    ] as const) {
      const registered = await giver.client.rpc("register_santa_assignment", {
        p_game_id: gameId,
        p_recipient: recipient.id,
      });
      expect(registered.error).toBeNull();
    }

    for (const [guesser, target] of [
      [first, creator],
      [second, first],
      [third, second],
      [creator, third],
    ] as const) {
      const guessed = await guesser.client.rpc("place_santa_guess", {
        p_game_id: gameId,
        p_target: target.id,
      });
      expect(guessed.error).toBeNull();
    }

    const before = await first.client.rpc("get_santa_reveal", { p_game_id: gameId });
    expect(before.error).toBeNull();
    expect(unwrap(before)).toEqual({ revealed: false });

    const ended = await creator.client.rpc("close_secret_santa", { p_game_id: gameId });
    expect(ended.error).toBeNull();

    for (const bot of harness.members) {
      expect(sumReason(await gameLedger(harness.db, gameId, bot.id), "secret_santa_prize")).toBe(50);
    }

    const reveal = await first.client.rpc("get_santa_reveal", { p_game_id: gameId });
    const payload = unwrap(reveal) as { revealed: boolean; guesses: { correct: boolean }[] };
    expect(payload.revealed).toBe(true);
    expect(payload.guesses.every((guess) => guess.correct)).toBe(true);
  });

  test("cancelling before the reveal moves no Birre", async () => {
    const [creator, first] = harness.members;
    const created = await creator.client.rpc("create_secret_santa", {
      p_title: "QA Natale annullato",
      p_invitees: [first.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);

    expect((await creator.client.rpc("cancel_game", { p_game_id: gameId })).error).toBeNull();
    for (const bot of [creator, first]) {
      expect(await gameLedger(harness.db, gameId, bot.id)).toHaveLength(0);
    }
  });
});
