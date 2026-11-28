import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.E2E_SUPABASE_URL;
const serviceKey = process.env.E2E_SUPABASE_SERVICE_KEY;

test.beforeAll(() => {
  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "E2E_SUPABASE_URL and E2E_SUPABASE_SERVICE_KEY must point at the local Supabase stack",
    );
  }
});

function adminClient() {
  return createClient(supabaseUrl!, serviceKey!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

async function signInAsMember(page: Page): Promise<string> {
  const db = adminClient();
  const email = `reward-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) {
    throw new Error(`Could not create test member: ${created.error?.message ?? "no user"}`);
  }
  const userId = created.data.user.id;
  const profile = await db.from("profiles").insert({ id: userId, display_name: "E2E reward" });
  if (profile.error) throw profile.error;
  const membership = await db
    .from("memberships")
    .insert({ user_id: userId, role: "member", status: "active" });
  if (membership.error) throw membership.error;

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw new Error(link.error.message);
  const properties = link.data.properties;
  const actionUrl = new URL(properties.action_link);
  const tokenHash =
    properties.hashed_token ??
    actionUrl.searchParams.get("token_hash") ??
    actionUrl.searchParams.get("token");
  if (!tokenHash) throw new Error("Magic link did not contain a token hash");

  await page.goto(
    `/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=/`,
  );
  await page.getByRole("button", { name: "Entra in Birre Calde" }).click();
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  return userId;
}

function announceReward(page: Page, amount: number, reason: string) {
  return page.evaluate(
    ({ amount: value, reason: label }) =>
      window.dispatchEvent(
        new CustomEvent("birre:reward", { detail: { amount: value, reason: label } }),
      ),
    { amount, reason },
  );
}

async function seedAward(userId: string, amount: number, reason: string): Promise<string> {
  const db = adminClient();
  const now = new Date();
  const monthStart = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
  const season = await db.from("seasons").upsert(
    { month_start: monthStart, month_end: monthEnd, status: "active" },
    { onConflict: "month_start" },
  );
  if (season.error) throw season.error;
  const inserted = await db
    .from("point_transactions")
    .insert({
      user_id: userId,
      amount,
      reason,
      season_month: monthStart,
      note: "E2E reward timing",
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) throw inserted.error;
  return inserted.data.id;
}

test.describe("Birre reward animation", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows amount and reason, lands on the measured Classifica icon, then cleans up", async ({
    page,
  }) => {
    await signInAsMember(page);
    await announceReward(page, 25, "daily_poll_vote");

    const burst = page.locator(".reward-burst");
    await expect(burst).toHaveCount(1);
    await expect(burst.locator(".reward-text strong")).toHaveText("+25 🍺");
    await expect(burst.locator(".reward-text span")).toHaveText("Voto al sondaggio");
    await expect(burst.locator(".reward-beer")).toHaveCount(6);

    // The destination must come from the live DOM, not a hardcoded position.
    const nav = page.locator('.bottom-nav-item[data-nav="ranking"]');
    await expect(nav).toHaveCount(1);
    await expect
      .poll(() => nav.getAttribute("data-reward-hit"), { intervals: [50], timeout: 4200 })
      .toBe("");
    await expect(burst).toHaveCount(0, { timeout: 6000 });
  });

  test("starts the appear sound in the same tick as the message", async ({ page }) => {
    await signInAsMember(page);
    await page.evaluate(() => {
      const prototype = AudioBufferSourceNode.prototype;
      const start = prototype.start;
      (window as unknown as { soundStarts: number[] }).soundStarts = [];
      prototype.start = function (this: AudioBufferSourceNode, when?, offset?, duration?) {
        (window as unknown as { soundStarts: number[] }).soundStarts.push(performance.now());
        return start.call(this, when, offset, duration);
      };
    });

    await announceReward(page, 25, "daily_poll_vote");
    await expect(page.locator(".reward-text strong")).toHaveText("+25 🍺");
    const starts = await page.evaluate(
      () => (window as unknown as { soundStarts?: number[] }).soundStarts?.length ?? 0,
    );
    expect(starts).toBeGreaterThanOrEqual(1);
    // A gain must not play a second chime when it reaches Classifica.
    await page.waitForTimeout(3800);
    expect(
      await page.evaluate(
        () => (window as unknown as { soundStarts?: number[] }).soundStarts?.length ?? 0,
      ),
    ).toBe(1);
  });

  test("shows a signed loss that never reaches the Classifica icon", async ({ page }) => {
    await signInAsMember(page);
    await announceReward(page, -25, "bet_stake");

    const burst = page.locator(".reward-burst.is-loss");
    await expect(burst).toHaveCount(1);
    await expect(burst.locator(".reward-text strong")).toHaveText("-25 🍺");
    await expect(burst.locator(".reward-text span")).toHaveText("Puntata Bet");
    await expect(burst.locator(".reward-beer")).toHaveCount(6);
    await expect(page.locator('.bottom-nav-item[data-nav="ranking"][data-reward-hit]')).toHaveCount(
      0,
    );
    await expect(burst).toHaveCount(0, { timeout: 6000 });
  });

  test("scales the beer burst with the amount for gains and losses", async ({ page }) => {
    await signInAsMember(page);

    await announceReward(page, 100, "daily_custom_reward");
    await expect(
      page.locator('.reward-burst[data-reward-amount="100"] .reward-beer'),
    ).toHaveCount(10);
    await announceReward(page, -100, "bet_stake");
    await expect(
      page.locator('.reward-burst[data-reward-amount="-100"] .reward-beer'),
    ).toHaveCount(10);
    await announceReward(page, 1000000, "admin_adjustment");
    await expect(
      page.locator('.reward-burst[data-reward-amount="1000000"] .reward-beer'),
    ).toHaveCount(14);
  });

  test("does not replay an award already celebrated live", async ({ page }) => {
    const userId = await signInAsMember(page);
    await seedAward(userId, 20, "admin_adjustment");
    await announceReward(page, 20, "admin_adjustment");
    await expect(page.locator(".reward-text strong")).toHaveText("+20 🍺");

    await page.reload();
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
    await expect(page.locator(".reward-burst")).toHaveCount(0, { timeout: 2000 });
  });

  test("supports overlapping rewards without dropping either amount", async ({ page }) => {
    await signInAsMember(page);
    await announceReward(page, 25, "daily_poll_vote");
    await announceReward(page, 50, "daily_photo_correct");

    await expect(page.locator('.reward-burst[data-reward-amount="25"]')).toHaveCount(1);
    await expect(page.locator('.reward-burst[data-reward-amount="50"]')).toHaveCount(1);
    await expect(page.locator(".reward-burst")).toHaveCount(0, { timeout: 7000 });
  });

  test("reduced motion shows a static amount and never flies", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signInAsMember(page);
    await announceReward(page, 25, "daily_poll_vote");

    await expect(page.locator(".reward-text strong")).toHaveText("+25 🍺");
    await expect(page.locator(".reward-beer")).toHaveCount(0);
    await expect(page.locator('.bottom-nav-item[data-nav="ranking"]')).not.toHaveAttribute(
      "data-reward-hit",
    );
    await expect(page.locator(".reward-burst")).toHaveCount(0, { timeout: 4000 });
  });

  test("replays offline awards, adjustments and losses once on a cold start", async ({ page }) => {
    const userId = await signInAsMember(page);
    const db = adminClient();
    const now = new Date();
    const monthStart = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
    const season = await db.from("seasons").upsert(
      { month_start: monthStart, month_end: monthEnd, status: "active" },
      { onConflict: "month_start" },
    );
    if (season.error) throw season.error;
    const inserted = await db
      .from("point_transactions")
      .insert({
        user_id: userId,
        amount: 25,
        reason: "daily_poll_vote",
        season_month: monthStart,
        note: "E2E reward catch-up",
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) throw inserted.error;
    const negative = await db
      .from("point_transactions")
      .insert({
        user_id: userId,
        amount: -10,
        reason: "admin_adjustment",
        season_month: monthStart,
        note: "E2E adjustment loss",
      })
      .select("id")
      .single();
    if (negative.error || !negative.data) throw negative.error;

    await page.evaluate(() =>
      window.localStorage.setItem("birre-reward-last-seen", "00000000-0000-0000-0000-000000000000"),
    );
    await page.reload();
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();

    const gain = page.locator('.reward-burst[data-reward-amount="25"]');
    const loss = page.locator('.reward-burst[data-reward-amount="-10"]');
    await expect(gain.locator(".reward-text strong")).toHaveText("+25 🍺", { timeout: 3000 });
    await expect(gain.locator(".reward-text span")).toHaveText("Voto al sondaggio");
    await expect(loss.locator(".reward-text strong")).toHaveText("-10 🍺", { timeout: 3000 });
    await expect(loss.locator(".reward-text span")).toHaveText("Modifica Birre");
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem("birre-reward-last-seen")))
      .toBe(negative.data.id);
    await expect(page.locator(".reward-burst")).toHaveCount(0, { timeout: 7500 });

    // Ordinary in-app navigation must not replay the same award.
    await page.locator('.bottom-nav-item[data-nav="ranking"]').click();
    await expect(page.getByRole("heading", { name: "Classifica", level: 1 })).toBeVisible();
    await expect(page.locator(".reward-burst")).toHaveCount(0);
  });
});
