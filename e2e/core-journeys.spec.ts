import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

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
  await expect(page.locator(".streak-widget")).toContainText("/5");
  await expect(page.getByRole("img", { name: /Serie attuale/ })).toBeVisible();
  await expect(page.locator(".fortune-widget")).toContainText("RUOTA DELLA FORTUNA");
  await expect(page.locator(".home-shortcuts .cronache-icon")).toBeVisible();
  await expect(page.locator(".home-shortcuts .cronache-icon")).toHaveAttribute(
    "data-sfx",
    "journal",
  );
  await expect(page.locator(".home-shortcuts .bacheca-icon")).toBeVisible();
  await expect(page.locator(".home-shortcuts .bacheca-icon")).toHaveAttribute(
    "data-sfx",
    "bacheca",
  );
  await expect(page.locator(".home-shortcuts .bacheca-icon img")).toHaveAttribute(
    "src",
    /bacheca-icon\.webp/,
  );
  await expect(page.locator(".heading-actions .cronache-icon")).toHaveCount(0);
  await expect(page.locator(".heading-actions .bacheca-icon")).toHaveCount(0);
  expect(
    (await page.locator(".bottom-nav-item > span:last-child").allTextContents()).map((s) => s.trim()),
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

test("the Cronache generator endpoint rejects calls without the cron secret", async ({ page }) => {
  const response = await page.request.post("/api/cronache/generate");
  expect(response.status()).toBe(401);
});

test("a member signs in and reaches Home", async ({ page }) => {
  await signInAsMember(page);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  await expect(page.getByText("E2E membro").first()).toBeVisible();

  const month = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Zurich",
    month: "long",
  }).format(new Date());
  await expect(page.locator(".season-emblem")).toBeVisible();
  await expect(page.locator(".season-emblem")).toHaveCSS("cursor", "pointer");
  await expect(page.locator(".season-emblem-month")).toHaveText(month);
});

test("a member opens the Cronache archive from the Home heading", async ({ page }) => {
  await signInAsMember(page);
  await page.locator(".cronache-icon").click();
  await expect(page).toHaveURL(/\/cronache$/);
  await expect(page.getByRole("heading", { name: "Cronache di Birre", level: 1 })).toBeVisible();
  await expect(page.locator(".cronache-masthead")).toBeVisible();
  await expect(
    page.getByText("Ogni lunedì una nuova cronaca ripercorre la settimana del gruppo."),
  ).toBeVisible();
  const entries = await page.locator(".cronache-entry").count();
  if (entries === 0) {
    await expect(page.locator(".cronache-empty-notice")).toBeVisible();
    await expect(page.getByText("La prima cronaca arriva presto")).toBeVisible();
    await expect(page.locator(".cronache-page > .back-link")).toBeVisible();
  }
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
  await expect(page.locator(".daily-participation")).toContainText("Voto registrato");

  await page.goto("/play/pool");
  await expect(page.getByRole("heading", { name: "Il tuo pool", level: 1 })).toBeVisible();
  await expect(page.locator(".pool-entry").filter({ hasText: "Sondaggio end-to-end" })).toBeVisible();
});

test("a photo proposal can set the Bacheca title", async ({ page }) => {
  await signInAsMember(page);
  const title = `Gita al lago ${Date.now()}`;

  const response = await page.goto("/play/crea");
  expect(response?.status()).toBe(200);
  await page.locator(".crea-section-block > summary").first().click();
  const form = page.locator(".crea-proposal").filter({ hasText: "Foto del giorno" });
  await form.locator("summary").click();
  const photo = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 180, g: 130, b: 90 } },
  })
    .jpeg()
    .toBuffer();
  await form.locator('input[name="photo"]').setInputFiles({
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await form.locator('select[name="month"]').selectOption("6");
  await form.locator('select[name="year"]').selectOption(String(new Date().getFullYear()));
  await form.locator('input[name="title"]').fill(title);
  await form.getByRole("button", { name: "Aggiungi al pool" }).click();

  await expect(page.getByText("Foto aggiunta al pool.")).toBeVisible();
  const row = await adminClient()
    .from("daily_pool_entries")
    .select("title")
    .eq("title", title)
    .single();
  expect(row.error).toBeNull();
  expect(row.data?.title).toBe(title);
});

test("a member can edit their profile", async ({ page }) => {
  await signInAsMember(page);

  const response = await page.goto("/profile");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Profilo", level: 1 })).toBeVisible();
  await expect(page.getByText("IL TUO SPAZIO")).toHaveCount(0);
  await expect(page.getByText("PRIVATO · VISIBILE SOLO A TE")).toHaveCount(0);
  await expect(page.getByText(/La tua cronologia Birre/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Modifica il profilo" })).toHaveCount(0);

  await expect(
    page.locator(".signed-in").getByRole("button", { name: "Bevitore Semplice" }),
  ).toBeVisible();
  await expect(page.locator(".ledger-panel").getByText("RECENTI")).toBeVisible();
  const roleBadge = page.locator(".profile-card").getByRole("button", { name: "Bevitore Semplice" });
  const profileMotto = page.locator(".profile-card").getByText("Bevo, quindi sono.");
  await expect(roleBadge).toHaveAttribute("aria-expanded", "false");
  await expect(profileMotto).toBeHidden();
  await roleBadge.click();
  await expect(roleBadge).toHaveAttribute("aria-expanded", "true");
  await expect(profileMotto).toBeVisible();
  await roleBadge.click();
  await expect(roleBadge).toHaveAttribute("aria-expanded", "false");
  await expect(profileMotto).toBeHidden();

  await page.getByRole("link", { name: "Impostazioni" }).click();
  await expect(page).toHaveURL(/\/profile\/impostazioni$/);
  await expect(page.getByRole("heading", { name: "Modifica il profilo" })).toBeVisible();
  await expect(page.locator(".settings-collapsible[open]")).toHaveCount(0);
  await expect(page.getByText(/La foto è visibile a tutti i membri/)).toHaveCount(0);
  await expect(page.getByText(/Scegli e salva almeno una categoria/)).toHaveCount(0);
  await expect(page.getByText("Non attive su questo dispositivo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Attiva notifiche" })).toHaveCount(0);

  await page.getByText("Modifica il profilo", { exact: true }).click();
  await page.getByLabel("Nome visualizzato").fill("E2E nuovo nome");
  await page.getByRole("button", { name: "Salva profilo" }).click();
  await expect(page.getByText("Profilo aggiornato.")).toBeVisible();

  // Notification preferences are private and opt-in; categories start unchecked.
  await page.getByText("Preferenze", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Notifiche push" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Giochi e attività/ }).check();
  await page.getByRole("button", { name: "Salva preferenze" }).click();
  await expect(page.getByText("Preferenze notifiche salvate.")).toBeVisible();
});

test("a member can open the ranking and their profile", async ({ page }) => {
  const userId = await signInAsMember(page);

  const ranking = await page.goto("/ranking");
  expect(ranking?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Classifica", level: 1 })).toBeVisible();
  await expect(page.locator(".season-emblem")).toBeVisible();
  await expect(page.getByText("STAGIONALE")).toBeVisible();
  await expect(page.getByText("ALL-TIME")).toBeVisible();
  await expect(page.getByText(/pari merito/i)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Classifica assoluta", level: 2 })).toBeVisible();
  await expect(
    page.locator(".ranking-panel").getByText(/Bevitore Semplice/).first(),
  ).toBeVisible();
  await expect(
    page.locator(".all-time-panel").getByText(/Bevitore Semplice/).first(),
  ).toBeVisible();
  await expect(page.locator(".weekly-panel")).not.toContainText(
    /Mastro Birraio|Salsicciaro Maggiore|Bevitore Semplice/,
  );

  const inspect = await page.goto(`/profile/${userId}`);
  expect(inspect?.status()).toBe(200);
  await expect(page.getByText("PROFILO DEL GRUPPO")).toBeVisible();
  const groupRoleBadge = page.locator(".profile-card").getByRole("button", { name: "Bevitore Semplice" });
  const groupMotto = page.locator(".profile-card").getByText("Bevo, quindi sono.");
  await expect(groupRoleBadge).toHaveAttribute("aria-expanded", "false");
  await groupRoleBadge.click();
  await expect(groupRoleBadge).toHaveAttribute("aria-expanded", "true");
  await expect(groupMotto).toBeVisible();
  await groupRoleBadge.click();
  await expect(groupRoleBadge).toHaveAttribute("aria-expanded", "false");
  await expect(groupMotto).toBeHidden();

  await expect(page.getByRole("heading", { name: "Movimenti Birre" })).toBeVisible();
  await expect(page.getByText("Nessun movimento ancora.")).toBeVisible();
  await expect(page.getByText("Ultimi 5 movimenti, visibili a tutti i membri del gruppo.")).toHaveCount(0);
  await expect(page.locator(".profile-stats")).toContainText("Serie attuale / record");
  await expect(page.locator(".settings-facts")).toContainText("Serie record");

  const profile = await page.goto("/profile");
  expect(profile?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Profilo", level: 1 })).toBeVisible();
  await expect(page.locator(".profile-stats")).toContainText("Serie attuale / record");
  await expect(page.locator(".settings-facts")).toContainText("Serie record");
});

test.describe("beer-glass page transition", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const tabs = [
    { label: "Eventi", url: /\/events$/, heading: "Eventi" },
    { label: "Gioca", url: /\/play$/, heading: "Gioca" },
    { label: "Home", url: /\/$/, heading: "Home" },
    { label: "Classifica", url: /\/ranking$/, heading: "Classifica" },
    { label: "Profilo", url: /\/profile$/, heading: "Profilo" },
  ];

  test("plays between all five tabs and clears after each navigation", async ({ page }) => {
    await signInAsMember(page);

    for (const tab of tabs) {
      const overlay = page.locator(".beer-overlay");
      await page.locator(".bottom-nav-item").filter({ hasText: tab.label }).click();

      await expect(overlay).toBeVisible();
      await expect(overlay).toHaveAttribute("data-phase", "pouring");
      await expect(overlay).toHaveCSS("background-color", "rgb(239, 228, 207)");
      await expect(page).toHaveURL(tab.url);
      // The route is already committed while the mug is still on screen.
      await expect(overlay).toBeVisible();
      await expect(page.locator(".route-loading")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: tab.heading, level: 1 })).toBeVisible();
      await expect(overlay).toHaveCount(0, { timeout: 6000 });
    }
  });

  test("keeps the streak widget and the wheel widget side by side", async ({ page }) => {
    await signInAsMember(page);

    const widget = await page.locator(".streak-widget").boundingBox();
    const fortune = await page.locator(".fortune-widget").boundingBox();
    expect(widget).not.toBeNull();
    expect(fortune).not.toBeNull();
    expect(Math.abs((widget?.y ?? 0) - (fortune?.y ?? 0))).toBeLessThan(2);
    expect(widget?.width ?? 0).toBeGreaterThan(140);
    expect(fortune?.width ?? 0).toBeCloseTo(widget?.width ?? 0, 0);
  });

  test("blocks a second tap while the glass is filling", async ({ page }) => {
    await signInAsMember(page);

    await page.locator(".bottom-nav-item").filter({ hasText: "Gioca" }).click();
    await expect(page.locator(".beer-overlay")).toBeVisible();

    // dispatchEvent bypasses the overlay's pointer blocking, like a keyboard tap.
    await page
      .locator(".bottom-nav-item")
      .filter({ hasText: "Classifica" })
      .dispatchEvent("click");

    await expect(page).toHaveURL(/\/play$/);
    await expect(page.getByRole("heading", { name: "Gioca", level: 1 })).toBeVisible();
    await expect(page.locator(".beer-overlay")).toHaveCount(0, { timeout: 6000 });
  });

  test("reduced motion still reaches the destination", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signInAsMember(page);

    await page.locator(".bottom-nav-item").filter({ hasText: "Eventi" }).click();
    await expect(page.locator(".beer-overlay")).toBeVisible();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.locator(".beer-overlay")).toHaveCount(0, { timeout: 6000 });
  });
});

test("a member adds a Bacheca photo and downloads it", async ({ page }) => {
  // Keep the direct-download path deterministic in desktop Chromium.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    });
  });

  const userId = await signInAsMember(page);
  await page.locator(".bacheca-icon").click();
  await expect(page).toHaveURL(/\/bacheca$/);
  await expect(
    page.getByRole("heading", { name: "Bacheca delle Memorie", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Torna alla Home" })).toBeVisible();
  await expect(page.locator(".bacheca-empty")).toBeVisible();

  await page.locator(".bacheca-add summary").click();
  const years = await page
    .locator('.bacheca-add select[name="year"] option')
    .allTextContents();
  expect(years[0]).toBe("2026");
  expect(years).not.toContain("2025");
  const jpeg = await sharp({
    create: {
      width: 6,
      height: 4,
      channels: 3,
      background: { r: 180, g: 130, b: 80 },
    },
  })
    .jpeg()
    .toBuffer();

  await page.locator('input[name="photo"]').setInputFiles({
    name: "gita.jpg",
    mimeType: "image/jpeg",
    buffer: jpeg,
  });
  await page.locator('input[name="caption"]').fill("Gita di prova");
  await page.locator('.bacheca-add select[name="day"]').selectOption("7");
  await page.getByRole("button", { name: "Aggiungi alla Bacheca" }).click();

  const month = page.locator(".bacheca-group").first();
  await expect(month).toBeVisible();
  await month.locator("summary").click();
  await expect(page.locator(".bacheca-card")).toHaveCount(1);
  await expect(page.locator(".bacheca-caption")).toHaveText("Gita di prova");
  await expect(page.locator(".bacheca-image")).toHaveCSS("object-fit", "cover");
  await expect(page.locator(".bacheca-meta")).toContainText(/7 \w+ 2026/);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Scarica bacheca-/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^bacheca-\d{4}-\d{2}-[0-9a-f]{8}\.jpg$/,
  );

  const db = adminClient();
  const rows = await db
    .from("memory_board_photos")
    .select("object_path")
    .eq("uploader_id", userId);
  expect(rows.error).toBeNull();
  const removed = await db
    .from("memory_board_photos")
    .delete()
    .eq("uploader_id", userId);
  expect(removed.error).toBeNull();
  if (rows.data?.length) {
    await db.storage
      .from("daily-photos")
      .remove(rows.data.map((row) => row.object_path));
  }
});

test("a member can go back to Home from the Ruota page", async ({ page }) => {
  await signInAsMember(page);
  await page.goto("/ruota");

  const back = page.getByRole("link", { name: "Torna alla Home" });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
});
