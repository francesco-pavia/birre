import { expect, test } from "@playwright/test";

import { signInBotPage } from "../harness/bots";
import { unwrap } from "../harness/env";
import { createHarness, type Harness } from "../harness/scenario";
import { closeCurrentSeason, finishCurrentWeek } from "../harness/time";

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

    const ensured = await harness.adminBot.client.rpc("ensure_current_team_week");
    expect(ensured.error).toBeNull();
    await finishCurrentWeek(harness.db, harness.adminBot);

    const finalized = await harness.db
      .from("team_weeks")
      .select("id")
      .eq("status", "finalized")
      .order("starts_at", { ascending: false })
      .limit(1)
      .single();
    expect(finalized.error).toBeNull();
    if (!finalized.data) throw new Error("No finalized team week");

    const score = await harness.db.from("team_score_transactions").insert({
      team_week_id: finalized.data.id,
      team: "birre",
      points: 200,
      reason: "correction",
    });
    expect(score.error).toBeNull();

    // The new assignment is the one the recap presents for the coming week.
    const next = await harness.members[1].client.rpc("ensure_current_team_week");
    expect(next.error).toBeNull();

    await closeCurrentSeason(harness.db, harness.adminBot);

    await signInBotPage(page, viewer);

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Una nuova settimana!")).toBeVisible();
    await expect(dialog.getByText("Complimenti a Birre!", { exact: false })).toBeVisible();
    await expect(dialog.getByText("Le nuove squadre")).toBeVisible();

    await dialog.getByRole("button", { name: "Continua" }).click();

    await expect(dialog.getByText("Che stagione!")).toBeVisible();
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
