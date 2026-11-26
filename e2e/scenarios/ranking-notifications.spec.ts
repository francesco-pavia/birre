import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { createHarness, fundBots, type Harness } from "../harness/scenario";
import { closeCurrentSeason } from "../harness/time";

test.describe("ranking and notifications", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("monthly and all-time rankings use dense positions", async () => {
    // A large, identical balance isolates these bots from ledger rows left by
    // earlier scenarios in the same local database.
    await fundBots(harness, 100000);
    const leader = harness.members[0];
    const adjusted = await harness.adminBot.client.rpc("adjust_member_birre", {
      p_user_id: leader.id,
      p_amount: 50,
      p_note: "QA leader",
    });
    expect(adjusted.error).toBeNull();

    const monthly = await harness.members[1].client.rpc("get_monthly_leaderboard");
    expect(monthly.error).toBeNull();
    const leaderRow = unwrap(monthly).find((row) => row.user_id === leader.id);
    const ourIds = new Set(harness.bots.map((bot) => bot.id));
    const otherRows = unwrap(monthly).filter(
      (row) => row.user_id !== leader.id && ourIds.has(row.user_id),
    );
    expect(leaderRow?.position).toBe(1);
    expect(otherRows.every((row) => row.position === 2)).toBe(true);

    const allTime = await harness.members[1].client.rpc("get_all_time_leaderboard");
    expect(allTime.error).toBeNull();
    expect(unwrap(allTime).find((row) => row.user_id === leader.id)?.position).toBe(1);
  });

  test("closing a season writes a permanent badge to every member", async () => {
    await fundBots(harness, 100);
    await closeCurrentSeason(harness.raw, harness.adminBot);

    const badges = await harness.db.from("season_badges").select("user_id, position").in(
      "user_id",
      harness.bots.map((bot) => bot.id),
    );
    expect(badges.error).toBeNull();
    expect(unwrap(badges)).toHaveLength(harness.bots.length);
    expect(unwrap(badges).every((badge) => badge.position === 1)).toBe(true);
  });

  test("an event enqueues a notification only for members who opted in", async () => {
    const optedIn = harness.members[0];
    const optedOut = harness.members[1];

    const preferences = await harness.db.from("notification_preferences").insert({
      user_id: optedIn.id,
      games: false,
      events: true,
      season: false,
      week: false,
    });
    expect(preferences.error).toBeNull();

    const event = await harness.db.from("events").insert({
      organizer_id: harness.members[2].id,
      title: "QA evento notificato",
      starts_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    expect(event.error).toBeNull();

    const queue = await harness.db
      .from("notification_queue")
      .select("user_id, category, url")
      .eq("user_id", optedIn.id)
      .eq("category", "events");
    expect(queue.error).toBeNull();
    expect(unwrap(queue).length).toBeGreaterThan(0);
    expect(unwrap(queue)[0].url).toMatch(/^\/events/);

    const silent = await harness.db
      .from("notification_queue")
      .select("id")
      .eq("user_id", optedOut.id)
      .eq("category", "events");
    expect(silent.data).toHaveLength(0);
  });

  test("the push flush endpoint rejects a request without the cron secret", async ({ page }) => {
    const response = await page.request.post("/api/push/flush");
    expect(response.status()).toBe(401);
  });
});
