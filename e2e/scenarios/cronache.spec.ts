import { expect, test } from "@playwright/test";

import { signInBotPage } from "../harness/bots";
import { createHarness, type Harness } from "../harness/scenario";

test.describe("Cronache di Birre", { tag: "@deep" }, () => {
  let harness: Harness;
  const publishedWeek = "2020-01-06";
  const draftWeek = "2020-01-13";

  test.beforeEach(async () => {
    harness = await createHarness(1);
    const publishedText = `Cronaca ${harness.runId} già pubblicata\n\n**Grasso** e *corsivo*`;
    const draftText = `Cronaca ${harness.runId} in bozza`;

    const seeded = await harness.db.from("cronache").insert([
      {
        week_start: publishedWeek,
        status: "published",
        generator: "stub",
        content: publishedText,
        published_at: new Date().toISOString(),
        published_by: harness.adminBot.id,
      },
      {
        week_start: draftWeek,
        status: "draft",
        generator: "stub",
        content: draftText,
      },
    ]);
    expect(seeded.error).toBeNull();
  });

  test.afterEach(async () => {
    if (harness) {
      await harness.db.from("cronache").delete().in("week_start", [publishedWeek, draftWeek]);
      await harness.cleanup();
    }
  });

  test("members read published journals only; an admin publishes a draft", async ({ page }) => {
    const memberText = `Cronaca ${harness.runId} già pubblicata`;
    const draftText = `Cronaca ${harness.runId} in bozza`;

    await signInBotPage(page, harness.members[0]);
    await expect(page.locator(".cronache-icon")).toHaveAttribute("data-sfx", "journal");
    await expect(page.locator(".cronache-badge")).toBeVisible();
    await page.locator(".cronache-icon").click();
    await expect(page).toHaveURL(/\/cronache$/);
    await expect(page.getByRole("heading", { name: "Cronache di Birre", level: 1 })).toBeVisible();
    await expect(page.locator(".cronache-page > .back-link")).toBeVisible();
    await expect(page.locator(".cronache-summary-number").last()).toHaveText("N. 1");
    await expect(page.locator(".cronache-issue-summary").first()).toHaveAttribute(
      "data-sfx",
      "journal",
    );
    await expect(page.locator(".cronache-summary-week").first()).toContainText(
      "12 gennaio",
    );

    const publishedIssue = page.locator(".cronache-issue").filter({ hasText: memberText });
    await publishedIssue.locator("summary").click();
    await expect(page.getByText(`Cronaca ${harness.runId} già pubblicata`)).toBeVisible();
    await expect(page.locator(".cronache-issue-body strong")).toHaveText("Grasso");
    await expect(page.locator(".cronache-issue-body em")).toHaveText("corsivo");
    await expect(page.getByText(draftText)).toHaveCount(0);
    await expect(page.getByText("Modalità dimostrativa · AI non configurata").first()).toBeVisible();

    const adminPage = await page.context().newPage();
    await signInBotPage(adminPage, harness.adminBot);
    await adminPage.goto("/admin");
    const panel = adminPage.locator("details.admin-collapsible").filter({
      hasText: "Cronache di Birre",
    });
    await panel.locator("summary").click();
    const row = panel.locator(".cronache-admin-row").filter({ hasText: draftText });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Pubblica" }).click();
    await expect(row).toHaveCount(0);

    await page.reload();
    const draftIssue = page.locator(".cronache-issue").filter({ hasText: draftText });
    await draftIssue.locator("summary").click();
    await expect(page.getByText(draftText)).toBeVisible();

    await page.goto("/");
    await expect(page.locator(".cronache-badge")).toHaveCount(0);
  });

  test("an admin can generate a demo draft on demand", async ({ page }) => {
    await signInBotPage(page, harness.adminBot);
    await page.goto("/admin");
    const panel = page.locator("details.admin-collapsible").filter({
      hasText: "Cronache di Birre",
    });
    await panel.locator("summary").click();
    await panel.getByRole("button", { name: "Genera bozza ora" }).click();
    await expect(
      panel.getByText("Bozza dimostrativa generata: il generatore AI non è ancora configurato."),
    ).toBeVisible();
    await expect(panel.locator(".cronache-admin-row")).not.toHaveCount(0);

    const generatedRow = panel.locator(".cronache-admin-row").first();
    const editor = generatedRow.getByRole("textbox", { name: "Testo della cronaca" });
    const editedText = "Cronaca riscritta a mano dall'amministratore";
    await editor.fill(editedText);
    await generatedRow.getByRole("button", { name: "Salva modifiche" }).click();
    await expect(generatedRow.getByText("Bozza aggiornata.")).toBeVisible();
    await expect(editor).toHaveValue(editedText);
  });
});
