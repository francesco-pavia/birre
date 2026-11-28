import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { sumReason } from "../harness/fixtures";
import { acceptInvitesAndStart, gameLedger } from "../harness/games";
import { createHarness, type Harness } from "../harness/scenario";

type Turn = { round_no: number; guesser_id: string; word: string };

async function turns(harness: Harness, gameId: string): Promise<Turn[]> {
  const result = await harness.db
    .from("game_intesa_rounds")
    .select("round_no, guesser_id, word")
    .eq("game_id", gameId)
    .order("round_no");
  if (result.error) throw result.error;
  return result.data;
}

test.describe("Intesa vincente", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("turns stay private, points are scored by the guesser and the winner is paid once", async () => {
    const [creator, first, second] = harness.members;
    const created = await creator.client.rpc("create_intesa_vincente", {
      p_title: "QA Intesa",
      p_prize: 60,
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);
    await acceptInvitesAndStart([first, second], creator, gameId);

    const rounds = await turns(harness, gameId);
    expect(rounds).toHaveLength(3);
    expect(new Set(rounds.map((round) => round.word)).size).toBe(3);

    const before = await first.client.rpc("get_intesa_reveal", { p_game_id: gameId });
    expect(unwrap(before)).toEqual({ revealed: false });

    const outcomes = ["correct", "wrong", "pass"];
    const players = [creator, first, second];
    const winner = rounds[0].guesser_id;

    for (const [index, round] of rounds.entries()) {
      const guesser = players.find((bot) => bot.id === round.guesser_id);
      const describer = players.find((bot) => bot.id !== round.guesser_id);
      expect(guesser).toBeDefined();
      expect(describer).toBeDefined();

      const guesserView = await guesser!.client.rpc("get_my_intesa_state", { p_game_id: gameId });
      expect(unwrap(guesserView)).toMatchObject({ amIGuesser: true, word: null });

      const describerView = await describer!.client.rpc("get_my_intesa_state", {
        p_game_id: gameId,
      });
      expect(unwrap(describerView)).toMatchObject({ word: round.word });

      const submitted = await guesser!.client.rpc("submit_intesa_result", {
        p_game_id: gameId,
        p_outcome: outcomes[index],
      });
      expect(submitted.error).toBeNull();
    }

    for (const bot of players) {
      const rows = await gameLedger(harness.db, gameId, bot.id);
      expect(sumReason(rows, "intesa_vincente_prize")).toBe(bot.id === winner ? 60 : 0);
    }

    const reveal = await second.client.rpc("get_intesa_reveal", { p_game_id: gameId });
    const payload = unwrap(reveal) as {
      revealed: boolean;
      prize: number;
      rounds: { word: string }[];
      winners: string[];
    };
    expect(payload.revealed).toBe(true);
    expect(payload.prize).toBe(60);
    expect(payload.rounds).toHaveLength(3);
    expect(payload.winners).toEqual([winner]);
  });

  test("a tied top score splits the prize with no Birre lost", async () => {
    const [creator, first, second] = harness.members;
    const created = await creator.client.rpc("create_intesa_vincente", {
      p_title: "QA Intesa pareggio",
      p_prize: 50,
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    const gameId = unwrap(created);
    await acceptInvitesAndStart([first, second], creator, gameId);

    const rounds = await turns(harness, gameId);
    const players = [creator, first, second];
    const earliest = [...players].sort((a, b) => (a.id < b.id ? -1 : 1))[0].id;
    for (const round of rounds) {
      const guesser = players.find((bot) => bot.id === round.guesser_id)!;
      const submitted = await guesser.client.rpc("submit_intesa_result", {
        p_game_id: gameId,
        p_outcome: "correct",
      });
      expect(submitted.error).toBeNull();
    }

    for (const bot of players) {
      const rows = await gameLedger(harness.db, gameId, bot.id);
      expect(sumReason(rows, "intesa_vincente_prize")).toBe(
        Math.floor(50 / 3) + (bot.id === earliest ? 50 % 3 : 0),
      );
    }
  });

  test("cancelling before the end moves no Birre", async () => {
    const [creator, first] = harness.members;
    const created = await creator.client.rpc("create_intesa_vincente", {
      p_title: "QA Intesa annullata",
      p_prize: 50,
      p_invitees: [first.id],
      p_creator_plays: true,
    });
    const gameId = unwrap(created);
    expect((await creator.client.rpc("cancel_game", { p_game_id: gameId })).error).toBeNull();
    expect(await gameLedger(harness.db, gameId, creator.id)).toHaveLength(0);
  });

  test("an unanswered round times out and maintenance opens the next turn", async () => {
    const [creator, first, second] = harness.members;
    const created = await creator.client.rpc("create_intesa_vincente", {
      p_title: "QA Intesa tempo",
      p_prize: 50,
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    const gameId = unwrap(created);
    await acceptInvitesAndStart([first, second], creator, gameId);

    const expiredStart = Date.now() - 61_000;
    const shifted = await harness.db
      .from("game_intesa_rounds")
      .update({
        started_at: new Date(expiredStart).toISOString(),
        ends_at: new Date(expiredStart + 60_000).toISOString(),
      })
      .eq("game_id", gameId)
      .eq("round_no", 1);
    if (shifted.error) throw shifted.error;

    const maintenance = await harness.db.rpc("run_due_maintenance");
    expect(maintenance.error).toBeNull();

    const state = await creator.client.rpc("get_my_intesa_state", { p_game_id: gameId });
    expect(unwrap(state)).toMatchObject({ currentRound: 2, totalRounds: 3 });
    const stored = await turns(harness, gameId);
    expect(stored[0].round_no).toBe(1);
    const round = await harness.db
      .from("game_intesa_rounds")
      .select("outcome, points")
      .eq("game_id", gameId)
      .eq("round_no", 1)
      .single();
    expect(round.data).toMatchObject({ outcome: "timeout", points: 0 });

    expect((await creator.client.rpc("cancel_game", { p_game_id: gameId })).error).toBeNull();
    expect(await gameLedger(harness.db, gameId, creator.id)).toHaveLength(0);
  });
});
