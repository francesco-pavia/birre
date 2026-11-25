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

/** Creates a real member and signs in through the token-hash confirmation page. */
async function signInAsMember(page: Page): Promise<string> {
  const db = adminClient();
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) {
    throw new Error(`Could not create test member: ${created.error?.message ?? "no user"}`);
  }
  const userId = created.data.user.id;

  const profile = await db
    .from("profiles")
    .insert({ id: userId, display_name: "E2E membro" });
  if (profile.error) throw profile.error;

  const membership = await db
    .from("memberships")
    .insert({ user_id: userId, role: "member", status: "active" });
  if (membership.error) throw membership.error;

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) {
    throw new Error(`Could not create magic link: ${link.error.message}`);
  }

  const properties = link.data.properties;
  const actionUrl = new URL(properties.action_link);
  const tokenHash =
    properties.hashed_token ??
    actionUrl.searchParams.get("token_hash") ??
    actionUrl.searchParams.get("token");

  if (!tokenHash) throw new Error("Magic link did not contain a token hash");

  // Use the app's own confirmation route, just like the email template does.
  await page.goto(
    `/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=magiclink&next=/`,
  );
  await page.getByRole("button", { name: "Entra in Birre Calde" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  expect(
    (
      await page
        .locator(".bottom-nav-item > span:not(.nav-icon):not(.nav-pending)")
        .allTextContents()
    ).map((s) => s.trim()),
  ).toEqual([
    "Eventi",
    "Gioca",
    "Home",
    "Classifica",
    "Profilo",
  ]);

  return userId;
}

test("the privacy notice is public", async ({ page }) => {
  const response = await page.goto("/privacy");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Privacy del gruppo" })).toBeVisible();
});

test("the push flush endpoint rejects calls without the cron secret", async ({ page }) => {
  const response = await page.request.post("/api/push/flush");
  expect(response.status()).toBe(401);
});

test("a member signs in and reaches Home", async ({ page }) => {
  await signInAsMember(page);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  await expect(page.getByText("E2E membro").first()).toBeVisible();
});

test("a member opens a Gioca section from the overview", async ({ page }) => {
  await signInAsMember(page);
  const response = await page.goto("/play");
  expect(response?.status()).toBe(200);
  await expect(page.locator(".play-panel")).toHaveCount(5);
  await page.getByRole("link", { name: /Attività del giorno/ }).click();
  await expect(page).toHaveURL(/\/play\/giornaliera$/);
});

test("a member votes in the daily poll and sees it on Home", async ({ page }) => {
  const userId = await signInAsMember(page);

  const db = adminClient();
  const entry = await db.from("daily_pool_entries").insert({
    kind: "poll",
    created_by: userId,
    title: "Sondaggio end-to-end",
    options: ["Birre", "Salsicce"],
  });
  if (entry.error) throw entry.error;

  const response = await page.goto("/play/giornaliera");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Attività del giorno", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Birre/ }).first().click();

  await expect(page.getByText("VOTO REGISTRATO")).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(/hanno votato/)).toBeVisible();
});

test("a member can edit their profile", async ({ page }) => {
  await signInAsMember(page);

  const response = await page.goto("/profile");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Modifica il profilo" })).toHaveCount(0);
  await page.getByRole("link", { name: "Impostazioni" }).click();
  await expect(page).toHaveURL(/\/profile\/impostazioni$/);
  await expect(page.getByRole("heading", { name: "Modifica il profilo" })).toBeVisible();

  await page.getByLabel("Nome visualizzato").fill("E2E nuovo nome");
  await page.getByRole("button", { name: "Salva profilo" }).click();
  await expect(page.getByText("Profilo aggiornato.")).toBeVisible();

  // Notification preferences are private and opt-in; categories start unchecked.
  await expect(page.getByRole("heading", { name: "Notifiche push" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Giochi e attività/ }).check();
  await page.getByRole("button", { name: "Salva preferenze" }).click();
  await expect(page.getByText("Preferenze notifiche salvate.")).toBeVisible();
});

test("a member can open the ranking and their profile", async ({ page }) => {
  await signInAsMember(page);

  const ranking = await page.goto("/ranking");
  expect(ranking?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Classifica", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Classifica assoluta", level: 2 })).toBeVisible();

  const profile = await page.goto("/profile");
  expect(profile?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Profilo", level: 1 })).toBeVisible();
});
