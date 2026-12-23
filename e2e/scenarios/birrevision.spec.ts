import { expect, request as apiRequest, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { anonKey, supabaseUrl, unwrap } from "../harness/env";
import type { Bot } from "../harness/bots";
import { createHarness, type Harness } from "../harness/scenario";

type Round = {
  id: string;
  status: string;
  startAt: string;
  revealAt: string;
  clipUrl: string | null;
  clipOffsetSeconds: number | null;
  clipDurationSeconds: number | null;
};

type State = {
  phase: string;
  hostId: string;
  currentRoundId: string | null;
  rounds: Round[];
  players: { userId: string }[];
};

async function signIn(page: Page, bot: Bot, db: Harness["db"]): Promise<void> {
  const verifier = createClient(supabaseUrl(), anonKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const link = await db.auth.admin.generateLink({ type: "magiclink", email: bot.email });
  if (link.error) throw link.error;
  const properties = link.data.properties as { hashed_token?: string; action_link?: string };
  const tokenHash =
    properties.hashed_token ?? new URL(properties.action_link ?? "").searchParams.get("token_hash");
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

async function stateOf(bot: Bot, gameId: string): Promise<State> {
  return unwrap(await bot.client.rpc("birrevision_get_state", { p_game_id: gameId })) as State;
}

function currentRound(state: State): Round {
  const rounds = state.rounds as Round[];
  const round = rounds.find((item) => item.id === state.currentRoundId);
  if (!round) throw new Error("No current round");
  return round;
}

async function forceDue(harness: Harness, roundId: string): Promise<void> {
  const { error } = await harness.raw
    .from("birrevision_rounds")
    .update({ start_at: new Date(Date.now() - 5000).toISOString(), reveal_at: new Date(Date.now() + 120_000).toISOString() })
    .eq("id", roundId);
  if (error) throw error;
}

async function scheduleUpcoming(harness: Harness, roundId: string): Promise<void> {
  const { error } = await harness.raw
    .from("birrevision_rounds")
    .update({
      start_at: new Date(Date.now() + 10_000).toISOString(),
      reveal_at: new Date(Date.now() + 120_000).toISOString(),
    })
    .eq("id", roundId);
  if (error) throw error;
}

async function forceRevealed(harness: Harness, roundId: string): Promise<void> {
  const { error } = await harness.raw
    .from("birrevision_rounds")
    .update({ reveal_at: new Date(Date.now() - 1000).toISOString() })
    .eq("id", roundId);
  if (error) throw error;
}

test.describe("Birrevision", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(3);
  });

  test.afterEach(async () => {
    await harness.cleanup();
  });

  test("two clients schedule the same clip and duplicate transitions are harmless", async () => {
    const [creator, first, second] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA due clienti",
        p_categories: ["sanremo"],
        p_rounds: 2,
        p_min_players: 2,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await first.client.rpc("birrevision_join", { p_code: created.code });
    await second.client.rpc("birrevision_join", { p_code: created.code });
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });

    const stateA = await stateOf(first, gameId);
    const stateB = await stateOf(second, gameId);
    const roundA = currentRound(stateA);
    const roundB = currentRound(stateB);
    expect(roundA.id).toBe(roundB.id);
    expect(roundA.clipUrl).toBe(roundB.clipUrl);
    expect(roundA.clipOffsetSeconds).toBe(roundB.clipOffsetSeconds);
    expect(roundA.clipDurationSeconds).toBe(roundB.clipDurationSeconds);
    expect(roundA.startAt).toBe(roundB.startAt);
    expect(roundA.revealAt).toBe(roundB.revealAt);

    await forceDue(harness, roundA.id);
    const dueRound = currentRound(await stateOf(first, gameId));
    const form = (round: Round) => ({
      p_game_id: gameId,
      p_round_id: round.id,
      p_deadline: round.startAt,
    });
    await Promise.all([
      first.client.rpc("birrevision_advance_if_due", form(dueRound)),
      second.client.rpc("birrevision_advance_if_due", form(dueRound)),
    ]);
    const { data: roundSong } = await harness.raw
      .from("birrevision_rounds")
      .select("song_id")
      .eq("id", roundA.id)
      .single();
    const { data: song } = await harness.raw
      .from("birrevision_songs")
      .select("title, artist")
      .eq("id", roundSong!.song_id)
      .single();
    await first.client.rpc("birrevision_submit_answer", {
      p_game_id: gameId,
      p_round_id: roundA.id,
      p_title: song!.title,
      p_artist: song!.artist,
    });
    await forceRevealed(harness, roundA.id);
    const revealedRound = currentRound(await stateOf(first, gameId));
    await Promise.all([
      first.client.rpc("birrevision_advance_if_due", form(revealedRound)),
      second.client.rpc("birrevision_advance_if_due", form(revealedRound)),
    ]);
    const events = await harness.raw
      .from("birrevision_round_events")
      .select("kind")
      .eq("round_id", roundA.id);
    expect((events.data ?? []).map((row: { kind: string }) => row.kind).sort()).toEqual(["reveal", "start"]);
    const advanced = await stateOf(first, gameId);
    expect((advanced.rounds as Round[]).filter((round) => round.status === "scheduled")).toHaveLength(1);

    const next = (advanced.rounds as Round[]).find((round) => round.status === "scheduled")!;
    await forceDue(harness, next.id);
    await forceRevealed(harness, next.id);
    const nextDue = currentRound(await stateOf(first, gameId));
    await first.client.rpc("birrevision_advance_if_due", {
      p_game_id: gameId,
      p_round_id: nextDue.id,
      p_deadline: nextDue.startAt,
    });
    const finished = await stateOf(first, gameId);
    expect(finished.phase).toBe("finished");
    const rewards = await harness.raw
      .from("birrevision_rewards")
      .select("source_id")
      .eq("game_id", gameId);
    const ledger = await harness.raw
      .from("point_transactions")
      .select("id")
      .eq("reason", "birrevision_conversion")
      .in("source_id", (rewards.data ?? []).map((row: { source_id: string }) => row.source_id));
    expect(ledger.data ?? []).toHaveLength(rewards.data?.length ?? 0);
  });

  test("a missed realtime event is recovered by sync without duplicate scoring", async () => {
    const [creator] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA sync",
        p_categories: ["sanremo"],
        p_rounds: 1,
        p_min_players: 1,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });
    const round = currentRound(await stateOf(creator, gameId));
    await forceDue(harness, round.id);
    await forceRevealed(harness, round.id);

    await creator.client.rpc("birrevision_sync", { p_game_id: gameId });
    const first = await stateOf(creator, gameId);
    expect(first.phase).toBe("finished");
    await creator.client.rpc("birrevision_sync", { p_game_id: gameId });
    const second = await stateOf(creator, gameId);
    expect(second.phase).toBe("finished");
    const rewards = await harness.raw
      .from("birrevision_rewards")
      .select("game_id")
      .eq("game_id", gameId);
    expect(rewards.data ?? []).toHaveLength(1);
  });

  test("host disconnection during playback elects a new host without moving deadlines", async () => {
    const [creator, other, third] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA host",
        p_categories: ["sanremo"],
        p_rounds: 2,
        p_min_players: 1,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await other.client.rpc("birrevision_join", { p_code: created.code });
    await third.client.rpc("birrevision_join", { p_code: created.code });
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });
    const round = currentRound(await stateOf(other, gameId));
    await forceDue(harness, round.id);

    const before = await harness.raw
      .from("birrevision_rounds")
      .select("start_at, reveal_at")
      .eq("id", round.id)
      .single();
    await harness.raw
      .from("birrevision_players")
      .update({ last_seen_at: new Date(Date.now() - 10 * 60_000).toISOString() })
      .eq("game_id", gameId)
      .eq("user_id", creator.id);
    await harness.raw
      .from("birrevision_players")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("game_id", gameId)
      .eq("user_id", other.id);
    await harness.raw
      .from("birrevision_players")
      .update({ last_seen_at: new Date(Date.now() - 1000).toISOString() })
      .eq("game_id", gameId)
      .eq("user_id", third.id);
    await Promise.all([
      other.client.rpc("birrevision_claim_host", { p_game_id: gameId, p_expected_host: creator.id }),
      third.client.rpc("birrevision_claim_host", { p_game_id: gameId, p_expected_host: creator.id }),
    ]);
    const afterElection = await stateOf(other, gameId);
    expect(afterElection.hostId).toBe(other.id);
    const hostEvents = await harness.raw
      .from("birrevision_events")
      .select("kind")
      .eq("game_id", gameId)
      .eq("kind", "host_changed");
    expect(hostEvents.data ?? []).toHaveLength(1);
    const after = await harness.raw
      .from("birrevision_rounds")
      .select("start_at, reveal_at")
      .eq("id", round.id)
      .single();
    expect(after.data).toEqual(before.data);

    await harness.raw
      .from("birrevision_players")
      .update({ last_seen_at: new Date(Date.now() - 10 * 60_000).toISOString() })
      .eq("game_id", gameId);
    await harness.db.rpc("run_due_maintenance", {});
    const paused = await stateOf(other, gameId);
    expect(paused.phase).toBe("paused");
    const scores = await harness.db
      .from("birrevision_players")
      .select("salsicce")
      .eq("game_id", gameId);
    expect(scores.data?.every((row: { salsicce: number }) => row.salsicce === 0)).toBe(true);

    await harness.raw
      .from("birrevision_players")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("game_id", gameId)
      .eq("user_id", other.id);
    await other.client.rpc("birrevision_sync", { p_game_id: gameId });
    const resumed = await stateOf(other, gameId);
    expect(resumed.phase).toBe("playing");
    expect((resumed.rounds as Round[]).some((item) => item.status === "scheduled")).toBe(true);
  });

  test("players can leave an active game and the host can cancel it", async () => {
    const [creator, other] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA gestione",
        p_categories: ["sanremo"],
        p_rounds: 2,
        p_min_players: 1,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await other.client.rpc("birrevision_join_room", { p_game_id: gameId });
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });

    await other.client.rpc("birrevision_leave_game", { p_game_id: gameId });
    const afterLeave = await stateOf(creator, gameId);
    expect(afterLeave.players).toHaveLength(1);

    await creator.client.rpc("birrevision_cancel_game", { p_game_id: gameId });
    const afterCancel = await stateOf(creator, gameId);
    expect(afterCancel.phase).toBe("cancelled");
    const rewards = await harness.raw
      .from("birrevision_rewards")
      .select("game_id")
      .eq("game_id", gameId);
    expect(rewards.data ?? []).toHaveLength(0);
    const listed = unwrap(await creator.client.rpc("birrevision_list_my_games", {})) as { id: string }[];
    expect(listed.some((row) => row.id === gameId)).toBe(false);
  });

  test("final results reveal every song and player answer", async ({ browser }) => {
    const [creator] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA finale",
        p_categories: ["sanremo"],
        p_rounds: 1,
        p_min_players: 1,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });
    const round = currentRound(await stateOf(creator, gameId));
    await forceDue(harness, round.id);
    await creator.client.rpc("birrevision_advance_if_due", {
      p_game_id: gameId,
      p_round_id: round.id,
      p_deadline: (await stateOf(creator, gameId)).rounds.find((item) => item.id === round.id)!.startAt,
    });
    const { data: roundSong } = await harness.raw
      .from("birrevision_rounds")
      .select("song_id")
      .eq("id", round.id)
      .single();
    const { data: song } = await harness.raw
      .from("birrevision_songs")
      .select("title, artist")
      .eq("id", roundSong!.song_id)
      .single();
    await creator.client.rpc("birrevision_submit_answer", {
      p_game_id: gameId,
      p_round_id: round.id,
      p_title: song!.title,
      p_artist: song!.artist,
    });
    await forceRevealed(harness, round.id);
    await creator.client.rpc("birrevision_sync", { p_game_id: gameId });

    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, creator, harness.db);
    await page.goto(`http://127.0.0.1:3000/play/birrevision/${gameId}`);
    await expect(page.getByText("I brani della serata")).toBeVisible();
    await expect(page.locator(".brv-song-recap").getByText(song!.title, { exact: true })).toBeVisible();
    await expect(page.locator(".brv-song-recap").getByText(song!.artist, { exact: true })).toBeVisible();
    await context.close();
  });

  test("the back link inside a game returns to Birrevision", async ({ browser }) => {
    const [creator] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA back link",
        p_categories: ["sanremo"],
        p_rounds: 1,
        p_min_players: 1,
      }),
    ) as { gameId: string; code: string };
    await creator.client.rpc("birrevision_start", { p_game_id: created.gameId });
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, creator, harness.db);
    await page.goto(`http://127.0.0.1:3000/play/birrevision/${created.gameId}`);
    await page.getByRole("link", { name: /Torna a Birrevision/ }).click();
    await expect(page).toHaveURL(/play\/birrevision$/);
    await context.close();
  });

  test("a member joins an open lobby without a code", async ({ browser }) => {
    const [creator, other] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA aperta",
        p_categories: ["sanremo"],
        p_rounds: 2,
        p_min_players: 2,
      }),
    ) as { gameId: string; code: string };
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, other, harness.db);
    await page.goto("http://127.0.0.1:3000/play/birrevision");
    await page.locator("button.brv-game-link", { hasText: "Birrevision QA aperta" }).click();
    await expect(page).toHaveURL(new RegExp(`/play/birrevision/${created.gameId}`));
    await expect(page.getByText("Giocatori (2)")).toBeVisible();
    await context.close();
  });

  test("the clip proxy requires membership and streams a fresh preview", async ({ browser }) => {
    const [creator] = harness.members;
    let { data: song } = await harness.raw
      .from("birrevision_songs")
      .select("id")
      .like("clip_path", "deezer:%")
      .eq("active", true)
      .limit(1)
      .maybeSingle();
    if (!song) {
      const { data: category } = await harness.db
        .from("birrevision_categories")
        .select("id")
        .eq("slug", "sanremo")
        .single();
      const created = await harness.raw
        .from("birrevision_songs")
        .insert({
          title: "Nel blu dipinto di blu",
          artist: "Domenico Modugno",
          category_id: category!.id,
          clip_path: "deezer:10180259",
          clip_offset_seconds: 0,
          clip_duration_seconds: 30,
          active: true,
        })
        .select("id")
        .single();
      if (created.error || !created.data) throw created.error ?? new Error("Song insert failed");
      song = created.data;
    }

    const anonymousContext = await apiRequest.newContext();
    const anonymous = await anonymousContext.get(`http://127.0.0.1:3000/api/birrevision/clip/${song.id}`);
    expect(anonymous.url()).toContain("/login");
    await anonymousContext.dispose();

    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, creator, harness.db);
    const response = await page.request.get(`http://127.0.0.1:3000/api/birrevision/clip/${song.id}`);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const descriptor = (await response.json()) as { url: string };
    expect(descriptor.url).toContain("cdnt-preview.dzcdn.net");
    const direct = (await page.evaluate(async (audioUrl) => {
      const audio = await fetch(audioUrl);
      return { status: audio.status, type: audio.headers.get("content-type") };
    }, descriptor.url)) as { status: number; type: string | null };
    expect(direct.status).toBe(200);
    expect(direct.type).toContain("audio/");
    await context.close();
  });

  test("two browser clients schedule the same clip window", async ({ browser }) => {
    const [creator, other] = harness.members;
    const created = unwrap(
      await creator.client.rpc("birrevision_create", {
        p_title: "Birrevision QA UI",
        p_categories: ["sanremo"],
        p_rounds: 1,
        p_min_players: 2,
      }),
    ) as { gameId: string; code: string };
    const gameId = created.gameId;
    await other.client.rpc("birrevision_join", { p_code: created.code });
    await creator.client.rpc("birrevision_start", { p_game_id: gameId });
    const round = currentRound(await stateOf(creator, gameId));
    await scheduleUpcoming(harness, round.id);

    const pages: Page[] = [];
    for (const bot of [creator, other]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.addInitScript(() => {
        (window as Window & { __brvSchedules?: { when: number; offset: number; duration: number }[] }).__brvSchedules = [];
        class FakeAudioContext {
          currentTime = 0;
          state = "running";
          destination = {};
          createBufferSource() {
            return {
              buffer: null,
              connect() {},
              disconnect() {},
              stop() {},
              onended: null,
              start(when: number, offset: number, duration: number) {
                const target = window as Window & {
                  __brvSchedules?: { when: number; offset: number; duration: number }[];
                };
                target.__brvSchedules?.push({ when, offset, duration });
              },
            };
          }
          createAnalyser() {
            return {
              fftSize: 256,
              frequencyBinCount: 128,
              connect() {},
              disconnect() {},
              getByteTimeDomainData(arr: Uint8Array) {
                arr.fill(128);
              },
            };
          }
          decodeAudioData() {
            return Promise.resolve({ duration: 30 });
          }
          resume() {
            return Promise.resolve();
          }
          getOutputTimestamp() {
            return { contextTime: 0, performanceTime: 0 };
          }
        }
        (window as Window & { AudioContext?: unknown }).AudioContext = FakeAudioContext;
      });
      await page.route("**/api/birrevision/clip/**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ url: "/birrevision/audio/brv-01.wav" }),
        });
      });
      await signIn(page, bot, harness.db);
      await page.goto(`http://127.0.0.1:3000/play/birrevision/${gameId}`);
      pages.push(page);
    }

    const schedules = await Promise.all(
      pages.map(async (page) => {
        await page.waitForFunction(
          () => ((window as Window & { __brvSchedules?: unknown[] }).__brvSchedules?.length ?? 0) > 0,
          undefined,
          { timeout: 30_000 },
        );
        return page.evaluate(
          () => (window as Window & { __brvSchedules?: unknown[] }).__brvSchedules ?? [],
        );
      }),
    );
    expect(schedules[0]).toHaveLength(1);
    expect(schedules[1]).toHaveLength(1);
    const [a, b] = schedules as { when: number; offset: number; duration: number }[][];
    expect(Math.abs(a[0].offset - b[0].offset)).toBeLessThan(0.25);
    expect(Math.abs(a[0].duration - b[0].duration)).toBeLessThan(0.25);
    expect(Math.abs(a[0].when - b[0].when)).toBeLessThan(0.1);
    for (const page of pages) await page.context().close();
  });
});
