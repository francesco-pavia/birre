import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { ledger, sumReason } from "../harness/fixtures";
import { createHarness, type Harness } from "../harness/scenario";

async function confessionInView(member: Harness["members"][number], id: string) {
  const games = await member.client.rpc("get_my_games");
  if (games.error) throw games.error;
  const rows = unwrap(games) as unknown as Record<string, unknown>[];
  return rows.find((row) => row.id === id) ?? null;
}

test.describe("Confessionale degli Ubriachi", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("a wrong guess reveals nothing; a correct guess pays 25 Birre", async () => {
    const [author, wrong, right, other] = harness.members;
    const created = await author.client.rpc("create_confession", {
      p_text: "Ho finito la birra prima di mezzanotte",
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created) as string;

    const wrongGuess = await wrong.client.rpc("submit_confession_guess", {
      p_game_id: gameId,
      p_target: other.id,
    });
    expect(wrongGuess.error).toBeNull();
    expect(unwrap(wrongGuess)).toEqual({ correct: false, authorId: null });

    const rightGuess = await right.client.rpc("submit_confession_guess", {
      p_game_id: gameId,
      p_target: author.id,
    });
    expect(rightGuess.error).toBeNull();
    expect(unwrap(rightGuess)).toEqual({ correct: true, authorId: author.id });

    expect(sumReason(await ledger(harness.db, right.id), "confessionale_prize")).toBe(25);
    expect(sumReason(await ledger(harness.db, wrong.id), "confessionale_prize")).toBe(0);

    const wrongView = await confessionInView(wrong, gameId);
    expect(wrongView?.confessionAuthorId).toBeNull();
    expect(wrongView?.confessionGuessCorrect).toBe(false);

    const rightView = await confessionInView(right, gameId);
    expect(rightView?.confessionAuthorId).toBe(author.id);
    expect(rightView?.confessionGuessCorrect).toBe(true);

    const extra = await right.client.rpc("submit_confession_guess", {
      p_game_id: gameId,
      p_target: author.id,
    });
    expect(extra.error?.message).toMatch(/already/i);

    const authorGuess = await author.client.rpc("submit_confession_guess", {
      p_game_id: gameId,
      p_target: other.id,
    });
    expect(authorGuess.error).not.toBeNull();
  });

  test("only the author closes early and no guesses arrive afterwards", async () => {
    const [author, other, second] = harness.members;
    const created = await author.client.rpc("create_confession", {
      p_text: "Confessione chiusa in anticipo",
    });
    const gameId = unwrap(created) as string;

    const denied = await other.client.rpc("close_confession", { p_game_id: gameId });
    expect(denied.error?.message).toMatch(/only the author/i);

    const closed = await author.client.rpc("close_confession", { p_game_id: gameId });
    expect(closed.error).toBeNull();

    const late = await second.client.rpc("submit_confession_guess", {
      p_game_id: gameId,
      p_target: author.id,
    });
    expect(late.error?.message).toMatch(/closed/i);
    expect(sumReason(await ledger(harness.db, second.id), "confessionale_prize")).toBe(0);
  });

  test("seven-day expiry is swept by maintenance", async () => {
    const [author, other] = harness.members;
    const created = await author.client.rpc("create_confession", {
      p_text: "Confessione che scade da sola",
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created) as string;

    const shifted = await harness.db
      .from("confession_games")
      .update({ closes_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", gameId);
    expect(shifted.error).toBeNull();

    const swept = await harness.db.rpc("run_due_maintenance");
    expect(swept.error).toBeNull();

    const view = await confessionInView(other, gameId);
    expect(view?.status).toBe("finished");
    expect(view?.confessionAuthorId).toBeNull();
  });
});
