import { expect, test } from "@playwright/test";

import { signInBotPage } from "../harness/bots";
import { unwrap } from "../harness/env";
import { createHarness, type Harness } from "../harness/scenario";
import { closeCurrentSeason } from "../harness/time";

test.describe("welcome recaps", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(3);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("weekly recap, then season finale, then the app, once per member", async ({ page }) => {
    const viewer = harness.members[0];
    const ids = harness.bots.map((bot) => bot.id);

    // The harness closes synthetic past periods, so make the bots old enough
    // to have been members of both of them.
    const joined = await harness.db
      .from("memberships")
      .update({ joined_at: "2019-12-01T00:00:00Z" })
      .in("user_id", ids);
    expect(joined.error).toBeNull();

    // Build two isolated, ordered weeks: a just-finished one with a known
    // winner, and the open week whose assignments the recap presents. Other
    // scenarios share the local database, so do not rely on today's real week.
    const now = Date.now();
    // Keep this week later than any week left by earlier scenarios, so the
    // recap always reads the score inserted below instead of a stale winner.
    const lastEnd = new Date(now - 1000).toISOString();
    const lastWeek = await harness.db
      .from("team_weeks")
      .insert({
        starts_at: new Date(now - 60 * 1000).toISOString(),
        ends_at: lastEnd,
        status: "finalized",
        finalized_at: lastEnd,
      })
      .select("id")
      .single();
    expect(lastWeek.error).toBeNull();
    if (!lastWeek.data) throw new Error("Could not create the finished week");

    const lastAssignments = await harness.db.from("team_assignments").insert(
      ids.map((id, index) => ({
        team_week_id: lastWeek.data.id,
        user_id: id,
        team: index % 2 === 0 ? ("birre" as const) : ("salsicce" as const),
      })),
    );
    expect(lastAssignments.error).toBeNull();

    const score = await harness.db.from("team_score_transactions").insert({
      team_week_id: lastWeek.data.id,
      team: "birre",
      points: 200,
      reason: "correction",
    });
    expect(score.error).toBeNull();

    const currentWeek = await harness.db
      .from("team_weeks")
      .insert({
        starts_at: new Date(now - 30 * 1000).toISOString(),
        ends_at: new Date(now + 6 * 24 * 60 * 60 * 1000).toISOString(),
        status: "open",
        finalized_at: null,
      })
      .select("id")
      .single();
    expect(currentWeek.error).toBeNull();
    if (!currentWeek.data) throw new Error("Could not create the current week");

    const currentAssignments = await harness.db.from("team_assignments").insert(
      ids.map((id, index) => ({
        team_week_id: currentWeek.data.id,
        user_id: id,
        team: index % 2 === 0 ? ("birre" as const) : ("salsicce" as const),
      })),
    );
    expect(currentAssignments.error).toBeNull();

    await closeCurrentSeason(harness.db, harness.adminBot);

    await signInBotPage(page, viewer);

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Una nuova settimana!")).toBeVisible();
    await expect(dialog.getByText("Complimenti a Birre!", { exact: false })).toBeVisible();
    await expect(dialog.getByText("Le nuove squadre")).toBeVisible();

    await dialog.getByRole("button", { name: "Continua" }).click();

    await expect(dialog.getByRole("heading", { name: "Che stagione!" })).toBeVisible();
    await expect(dialog.getByText("Classifica finale")).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: "Gennaio 2020" }),
    ).toBeVisible();

    await dialog.getByRole("button", { name: "Continua" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const markers = await harness.db
      .from("recap_views")
      .select("kind, period_key")
      .eq("user_id", viewer.id);
    expect(markers.error).toBeNull();
    expect(unwrap(markers)).toHaveLength(2);
  });
});
