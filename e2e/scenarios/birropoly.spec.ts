import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { anonKey, supabaseUrl, unwrap } from "../harness/env";
import type { Bot } from "../harness/bots";
import { boardCoordinates, diceRotation } from "../../src/lib/birropoly/config";
import { createHarness, type Harness } from "../harness/scenario";

async function signInWithCookie(page: Page, bot: Bot, db: Harness["db"]): Promise<void> {
  const verifier = createClient(supabaseUrl(), anonKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const link = await db.auth.admin.generateLink({ type: "magiclink", email: bot.email });
  if (link.error) throw link.error;
  const properties = link.data.properties as { hashed_token?: string; action_link?: string };
  const tokenHash =
    properties.hashed_token ??
    new URL(properties.action_link ?? "").searchParams.get("token_hash");
  if (!tokenHash) throw new Error("No token hash in the magic link");
  const verified = await verifier.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (verified.error || !verified.data.session) throw verified.error;
  const session = verified.data.session;
  const ref = new URL(supabaseUrl()).hostname.split(".")[0];
  await page.context().addCookies([
    {
      name: `sb-${ref}-auth-token`,
      value: JSON.stringify({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
        token_type: "bearer",
        user: session.user,
      }),
      url: "http://127.0.0.1:3000",
    },
  ]);
}

test.describe("Birropoly", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(3);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("the 40 board cells occupy distinct positions, with 10 left of 9", () => {
    expect(boardCoordinates(9)).toEqual({ row: 10, col: 1 });
    expect(boardCoordinates(10)).toEqual({ row: 10, col: 0 });
    expect(boardCoordinates(20)).toEqual({ row: 0, col: 0 });
    const positions = new Set(
      Array.from({ length: 40 }, (_, index) => {
        const { row, col } = boardCoordinates(index);
        return `${row}-${col}`;
      }),
    );
    expect(positions.size).toBe(40);
  });

  test("every die value maps to a distinct final cube rotation", () => {
    const rotations = [1, 2, 3, 4, 5, 6].map((value) => diceRotation(value));
    expect(new Set(rotations.map((rotation) => `${rotation.x}:${rotation.y}`)).size).toBe(6);
    expect(diceRotation(1)).toEqual({ x: 0, y: 0 });
    expect(diceRotation(2)).toEqual({ x: -90, y: 0 });
    expect(diceRotation(3)).toEqual({ x: 0, y: -90 });
    expect(diceRotation(4)).toEqual({ x: 0, y: 90 });
    expect(diceRotation(5)).toEqual({ x: 90, y: 0 });
    expect(diceRotation(6)).toEqual({ x: 0, y: 180 });
  });

  test("a match is created, joined, started and dice are server-authoritative", async () => {
    const [creator, first, second] = harness.members;
    const created = await creator.client.rpc("birropoly_create", {
      p_title: "QA Birropoly",
      p_mode: "individual",
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created) as string;

    for (const invitee of [first, second]) {
      const accepted = await invitee.client.rpc("respond_game_invite", {
        p_game_id: gameId,
        p_accept: true,
      });
      expect(accepted.error).toBeNull();
    }

    const started = await creator.client.rpc("birropoly_start", { p_game_id: gameId });
    expect(started.error).toBeNull();

    const state = await creator.client.rpc("birropoly_get_state", { p_game_id: gameId });
    expect(state.error).toBeNull();
    expect((state.data as { phase: string }).phase).toBe("active");

    const balances = await harness.db
      .from("birropoly_players")
      .select("balance")
      .eq("game_id", gameId);
    expect(balances.data?.every((row) => row.balance === 1500)).toBe(true);

    const firstTurn = await harness.db
      .from("birropoly_players")
      .select("user_id")
      .eq("game_id", gameId)
      .eq("turn_order", 0)
      .single();
    const current = firstTurn.data!.user_id;
    const allPlayers = await harness.db
      .from("birropoly_players")
      .select("user_id,turn_order")
      .eq("game_id", gameId);
    expect(allPlayers.data).toHaveLength(3);
    const other = harness.members.find((member) => member.id !== current);
    expect(other).toBeDefined();
    const invalid = await other!.client.rpc("birropoly_roll", {
      p_game_id: gameId,
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(invalid.error?.message).toContain("Non è il tuo turno");

    const roller = harness.members.find((member) => member.id === current)!;
    const rolled = await roller.client.rpc("birropoly_roll", {
      p_game_id: gameId,
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(rolled.error).toBeNull();
    const rolls = await harness.db
      .from("birropoly_dice_rolls")
      .select("die1,die2")
      .eq("game_id", gameId);
    expect(rolls.data).toHaveLength(1);
  });

  test("two players cannot buy the same property and duplicate actions are rejected", async () => {
    const [creator, first] = harness.members;
    const created = await creator.client.rpc("birropoly_create", {
      p_title: "QA Birropoly acquisti",
      p_mode: "individual",
      p_invitees: [first.id],
      p_creator_plays: true,
    });
    const gameId = unwrap(created) as string;
    await first.client.rpc("respond_game_invite", { p_game_id: gameId, p_accept: true });
    await creator.client.rpc("birropoly_start", { p_game_id: gameId });

    await harness.db
      .from("birropoly_games")
      .update({ phase: "awaiting_purchase", pending_space: 1, turn_user_id: creator.id })
      .eq("game_id", gameId);

    const key = crypto.randomUUID();
    const bought = await creator.client.rpc("birropoly_buy", {
      p_game_id: gameId,
      p_idempotency_key: key,
    });
    expect(bought.error).toBeNull();

    const duplicate = await creator.client.rpc("birropoly_buy", {
      p_game_id: gameId,
      p_idempotency_key: key,
    });
    expect(duplicate.error).not.toBeNull();

    await harness.db
      .from("birropoly_games")
      .update({ phase: "awaiting_purchase", pending_space: 1, turn_user_id: creator.id })
      .eq("game_id", gameId);
    const secondBuy = await creator.client.rpc("birropoly_buy", {
      p_game_id: gameId,
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(secondBuy.error).not.toBeNull();

    const owner = await harness.db
      .from("birropoly_properties")
      .select("owner_user_id")
      .eq("game_id", gameId)
      .eq("space_index", 1)
      .single();
    expect(owner.data?.owner_user_id).toBe(creator.id);
  });

  test("team mode shares capital and requires majority approval for buildings", async () => {
    const [creator, first, second] = harness.members;
    const created = await creator.client.rpc("birropoly_create", {
      p_title: "QA Birropoly squadre",
      p_mode: "teams",
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    const gameId = unwrap(created) as string;
    await creator.client.rpc("birropoly_set_team", {
      p_game_id: gameId,
      p_user: creator.id,
      p_team: "birre",
    });
    await creator.client.rpc("birropoly_set_team", {
      p_game_id: gameId,
      p_user: first.id,
      p_team: "salsicce",
    });
    await creator.client.rpc("birropoly_set_team", {
      p_game_id: gameId,
      p_user: second.id,
      p_team: "salsicce",
    });
    for (const invitee of [first, second]) {
      await invitee.client.rpc("respond_game_invite", { p_game_id: gameId, p_accept: true });
    }
    await creator.client.rpc("birropoly_start", { p_game_id: gameId });

    const teams = await harness.db
      .from("birropoly_teams")
      .select("team,balance")
      .eq("game_id", gameId);
    expect(teams.data?.find((team) => team.team === "birre")?.balance).toBe(1500);
    expect(teams.data?.find((team) => team.team === "salsicce")?.balance).toBe(3000);

    await harness.db
      .from("birropoly_properties")
      .update({ owner_team: "birre" })
      .eq("game_id", gameId)
      .in("space_index", [1, 3]);
    await harness.db
      .from("birropoly_games")
      .update({ phase: "active", turn_user_id: creator.id })
      .eq("game_id", gameId);

    const unapproved = await creator.client.rpc("birropoly_build", {
      p_game_id: gameId,
      p_space_index: 1,
      p_approval_key: "qa-approval-key",
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(unapproved.error).not.toBeNull();

    const voted = await creator.client.rpc("birropoly_approve_action", {
      p_game_id: gameId,
      p_action_key: "qa-approval-key",
      p_approve: true,
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(voted.error).toBeNull();
    const built = await creator.client.rpc("birropoly_build", {
      p_game_id: gameId,
      p_space_index: 1,
      p_approval_key: "qa-approval-key",
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(built.error).toBeNull();
  });

  test("bankruptcy finishes the match and converts rewards exactly once", async () => {
    const [creator, first] = harness.members;
    const created = await creator.client.rpc("birropoly_create", {
      p_title: "QA Birropoly conversione",
      p_mode: "individual",
      p_invitees: [first.id],
      p_creator_plays: true,
      p_conversion_rate: 100,
    });
    const gameId = unwrap(created) as string;
    await first.client.rpc("respond_game_invite", { p_game_id: gameId, p_accept: true });
    await creator.client.rpc("birropoly_start", { p_game_id: gameId });

    await harness.db
      .from("birropoly_games")
      .update({ phase: "awaiting_purchase", pending_space: 1, turn_user_id: creator.id })
      .eq("game_id", gameId);
    await creator.client.rpc("birropoly_buy", {
      p_game_id: gameId,
      p_idempotency_key: crypto.randomUUID(),
    });

    const bankrupt = await first.client.rpc("birropoly_declare_bankruptcy", {
      p_game_id: gameId,
      p_idempotency_key: crypto.randomUUID(),
      p_creditor_user_id: creator.id,
    });
    expect(bankrupt.error).toBeNull();

    const finished = await harness.db
      .from("birropoly_games")
      .select("phase,winner_user_id")
      .eq("game_id", gameId)
      .single();
    expect(finished.data?.phase).toBe("finished");
    expect(finished.data?.winner_user_id).toBe(creator.id);

    const rewards = await harness.db
      .from("birropoly_rewards")
      .select("eligible_salsicce,birre_awarded,salsicce_remainder,source_id")
      .eq("game_id", gameId);
    expect(rewards.data).toHaveLength(1);
    expect(rewards.data![0].birre_awarded).toBe(14);

    await harness.db.rpc("run_due_maintenance", {});
    await harness.db.rpc("run_due_maintenance", {});
    const ledger = await harness.db
      .from("point_transactions")
      .select("id,amount,reason,source_id")
      .eq("user_id", creator.id)
      .eq("reason", "birropoly_conversion");
    const conversionRows = ledger.data?.filter(
      (row) => row.source_id === rewards.data![0].source_id,
    );
    expect(conversionRows).toHaveLength(1);
  });

  test("the game appears with other special games and creation works from there", async ({ page }) => {
    const [creator] = harness.members;
    await signInWithCookie(page, creator, harness.db);

    await page.goto("/play/partite");
    await expect(page.getByRole("heading", { name: "Partite speciali" })).toBeVisible();
    const creationCard = page.locator(".create-game-card").filter({ hasText: "Birropoly" });
    await expect(creationCard).toBeVisible();
    await creationCard.locator("summary").click();
    await creationCard.locator('input[name="title"]').fill("Birropoly E2E");
    await creationCard.locator('input[name="user_id"]').first().check();
    await creationCard.getByRole("button", { name: "Crea la partita" }).click();
    await expect(page).toHaveURL(/\/play\/birropoly\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: "Birropoly", level: 1 })).toBeVisible();

    await page.goto("/play/birropoly");
    await expect(page.getByText("Tempo di voto (secondi)")).toBeVisible();
    await expect(page.getByText("Voto squadra")).toHaveCount(0);
    await expect(page.getByText("Il tasso viene bloccato all’inizio della partita")).toHaveCount(0);
  });
});
