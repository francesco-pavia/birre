import { expect, test, type Locator, type Page } from "@playwright/test";

import { signInBotPage } from "../harness/bots";
import { unwrap } from "../harness/env";
import { acceptInvitesAndStart, gameNet } from "../harness/games";
import {
  forceDailyActivity,
  forceTeamWeek,
  ledger,
  sumReason,
  uploadJpeg,
} from "../harness/fixtures";
import { createHarness, fundBots, type Harness } from "../harness/scenario";
import { finishCurrentWeek } from "../harness/time";

test.describe("bot QA smoke", { tag: "@smoke" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("the admin bot approves a daily challenge through Gestione", async ({ page }: { page: Page }) => {
    const member = harness.members[0];
    const activity = await forceDailyActivity(harness.db, harness.adminBot, "custom", {
      created_by: member.id,
      title: "QA sfida giornaliera",
      challenge_form: "numeric",
      challenge_evidence: "numeric_result",
      challenge_objective: "Fai 10 passi",
      challenge_unit: "passi",
      challenge_target: 10,
      challenge_reward: 25,
    });
    const activityId = activity.id as string;

    const submitted = await member.client.rpc("submit_daily_challenge", {
      p_activity_id: activityId,
      p_value: 12,
      p_note: null,
      p_proof_path: null,
    });
    expect(submitted.error).toBeNull();

    await signInBotPage(page, harness.adminBot, harness.db);
    await page.goto("/admin");
    const queue = page
      .locator(".admin-collapsible")
      .filter({ hasText: "Completamenti da revisionare" });
    await queue.locator("summary").click();

    const item = queue.locator(".review-item").filter({ hasText: harness.label(0) });
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: "Approva" }).click();
    // Approval removes the completion from the pending queue.
    await expect(item).toHaveCount(0, { timeout: 10_000 });

    const rows = await ledger(harness.db, member.id);
    expect(sumReason(rows, "daily_custom_reward")).toBe(25);
  });

  test("a bet resolves and pays the winner proportionally", async () => {
    await fundBots(harness, 500);
    const [creator, first, second] = harness.members;

    const created = await creator.client.rpc("create_bet", {
      p_title: "QA scommessa",
      p_options: ["Birre", "Salsicce"],
      p_closes_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      p_invitees: [first.id, second.id],
      p_creator_plays: true,
    });
    expect(created.error).toBeNull();
    const gameId = unwrap(created);

    await acceptInvitesAndStart([first, second], creator, gameId);

    for (const [bot, option, stake] of [
      [creator, 0, 100],
      [first, 0, 100],
      [second, 1, 50],
    ] as const) {
      const placed = await bot.client.rpc("place_bet", {
        p_game_id: gameId,
        p_option: option,
        p_stake: stake,
      });
      expect(placed.error).toBeNull();
    }

    expect((await creator.client.rpc("close_bet", { p_game_id: gameId })).error).toBeNull();
    expect(
      (
        await creator.client.rpc("record_bet_outcome", {
          p_game_id: gameId,
          p_option: 0,
          p_refund: false,
        })
      ).error,
    ).toBeNull();

    expect(await gameNet(harness.db, gameId, creator.id)).toBe(25);
    expect(await gameNet(harness.db, gameId, first.id)).toBe(25);
    expect(await gameNet(harness.db, gameId, second.id)).toBe(-50);
  });

  test("sound preferences persist and UI works with effects disabled", async ({ page }: { page: Page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await signInBotPage(page, harness.members[0], harness.db);
    await page.goto("/profile/impostazioni");

    const preferences = page
      .locator(".settings-collapsible")
      .filter({ hasText: "Preferenze" });
    await preferences.locator("summary").click();

    const effectsRow = preferences.locator(".settings-facts > div").filter({ hasText: "Effetti sonori" });
    const musicRow = preferences.locator(".settings-facts > div").filter({ hasText: "Musica di sottofondo" });
    const effectsToggle = effectsRow.getByRole("checkbox");
    const effectsVolume = effectsRow.getByRole("slider");
    const musicVolume = musicRow.getByRole("slider");

    await expect(effectsToggle).toBeChecked();
    await expect(effectsVolume).toHaveValue("60");
    await expect(musicVolume).toHaveValue("35");

    await effectsToggle.uncheck();

    async function setRange(locator: Locator, value: number) {
      await locator.evaluate((element, next) => {
        const input = element as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, String(next));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
    }

    await setRange(effectsVolume, 20);
    await setRange(musicVolume, 70);

    await page.reload();
    await preferences.locator("summary").click();
    await expect(effectsToggle).not.toBeChecked();
    await expect(effectsVolume).toHaveValue("20");
    await expect(musicVolume).toHaveValue("70");

    // Sound being off must never block ordinary navigation.
    await page.getByRole("link", { name: "Torna al profilo" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    expect(pageErrors).toEqual([]);
  });

  test("a team week finalizes once its deadline is advanced", async () => {
    const author = harness.members[0];
    const weekId = await forceTeamWeek(
      harness.db,
      harness.bots,
      {
        created_by: author.id,
        objective: "QA testa a testa",
        form: "numeric",
        evidence: "numeric_result",
        unit: "passi",
      },
      {
        created_by: author.id,
        objective: "QA dentro squadra",
        form: "numeric",
        evidence: "numeric_result",
        unit: "passi",
        target: 100,
        require_all_members: false,
      },
    );

    await finishCurrentWeek(harness.raw, harness.adminBot);
    const week = await harness.db.from("team_weeks").select("status").eq("id", weekId).single();
    expect(week.error).toBeNull();
    expect(unwrap(week).status).toBe("finalized");
  });

  test("team panels show head-to-head progress with team names", async ({ page }: { page: Page }) => {
    const author = harness.members[0];
    const currentWeek = await author.client.rpc("ensure_current_team_week");
    expect(currentWeek.error).toBeNull();
    const weekId = currentWeek.data as string;

    // Use the real current week: Home reads it through ensure_current_team_week,
    // which resolves the Zurich week start rather than an arbitrary timestamp.
    // Seed this test's own pool entries and challenge rows: earlier harnesses
    // delete their bots, and the pool entries now clear the challenge reference
    // instead of blocking that deletion.
    const headEntry = await harness.db
      .from("team_challenge_entries")
      .insert({
        kind: "head_to_head",
        created_by: author.id,
        objective: "QA testa a testa",
        form: "numeric",
        evidence: "numeric_result",
        unit: "km",
        status: "active",
        drawn_cycle: null,
      })
      .select("id")
      .single();
    expect(headEntry.error).toBeNull();
    const withinEntry = await harness.db
      .from("team_challenge_entries")
      .insert({
        kind: "within_team",
        created_by: author.id,
        objective: "QA dentro squadra",
        form: "numeric",
        evidence: "numeric_result",
        unit: "passi",
        target: 100,
        require_all_members: false,
        status: "active",
        drawn_cycle: null,
      })
      .select("id")
      .single();
    expect(withinEntry.error).toBeNull();

    const challenges = await harness.raw.from("team_week_challenges").upsert(
      [
        {
          team_week_id: weekId,
          kind: "head_to_head",
          pool_entry_id: unwrap(headEntry).id,
          objective: "QA testa a testa",
          form: "numeric",
          evidence: "numeric_result",
          unit: "km",
          target: null,
          require_all_members: false,
        },
        {
          team_week_id: weekId,
          kind: "within_team",
          pool_entry_id: unwrap(withinEntry).id,
          objective: "QA dentro squadra",
          form: "numeric",
          evidence: "numeric_result",
          unit: "passi",
          target: 100,
          require_all_members: false,
        },
      ],
      { onConflict: "team_week_id,kind" },
    );
    expect(challenges.error).toBeNull();

    const assignments = await harness.raw.from("team_assignments").upsert([
      { team_week_id: weekId, user_id: harness.members[0].id, team: "birre" },
      { team_week_id: weekId, user_id: harness.members[1].id, team: "salsicce" },
    ]);
    expect(assignments.error).toBeNull();
    const birreMember = harness.members[0];
    const salsicceMember = harness.members[1];

    // Keep the expected totals deterministic across tests sharing this database.
    await harness.db.from("team_challenge_contributions").delete().eq("team_week_id", weekId);

    const proofPath = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg";
    await uploadJpeg(harness.db, "challenge-proof", proofPath);

    const approvedAt = new Date().toISOString();
    const contributions = await harness.db.from("team_challenge_contributions").insert([
      {
        team_week_id: weekId,
        team: "birre",
        user_id: birreMember.id,
        value: 12,
        proof_path: proofPath,
        review_status: "approved",
        reviewed_by: harness.adminBot.id,
        reviewed_at: approvedAt,
      },
      {
        team_week_id: weekId,
        team: "salsicce",
        user_id: salsicceMember.id,
        value: 4,
        review_status: "approved",
        reviewed_by: harness.adminBot.id,
        reviewed_at: approvedAt,
      },
    ]);
    expect(contributions.error).toBeNull();

    await signInBotPage(page, author, harness.db);
    await page.goto("/");
    const panel = page.locator(".team-panel");
    await expect(panel).toContainText("La sfida testa a testa");
    await expect(panel.locator(".team-progress")).toContainText("Birre");
    await expect(panel.locator(".team-progress")).toContainText("Salsicce");
    await expect(panel.locator(".team-progress")).toContainText("12 km");
    await expect(panel.locator(".team-progress")).toContainText("4 km");
    await expect(panel.locator(".team-progress-bar i").first()).toHaveAttribute(
      "style",
      /width:75%/,
    );

    await page.goto("/play/squadre");
    const head = page.locator(".challenge-card").filter({ hasText: "QA testa a testa" });
    const within = page.locator(".challenge-card").filter({ hasText: "QA dentro squadra" });
    await expect(head.locator(".team-progress")).toContainText("Birre");
    await expect(head.locator(".team-progress")).toContainText("Salsicce");
    await expect(head.locator(".challenge-kind")).toContainText("200 BIRRE");
    await expect(within.locator(".challenge-kind")).toContainText("200 BIRRE");
    await expect(head.locator(".game-motif.motif-head_to_head")).toHaveCount(1);
    await expect(within.locator(".game-motif.motif-within_team")).toHaveCount(1);
    await expect(within.locator(".challenge-symbol")).not.toContainText("✓");
    await expect(head).not.toContainText("La tua squadra");
    await expect(head.locator(".contribution-proof-thumb")).toHaveCount(1);
    await expect(within.locator(".challenge-metric")).toContainText("Birre");
    await expect(within.locator(".challenge-metric")).toContainText("Salsicce");
    await expect(within.locator(".challenge-metric")).toContainText("🍺");
    await expect(within.locator(".challenge-metric .team-name")).toHaveCount(2);
  });

  test("the shared calendar shows every event of a day while the list stays current and recent", async ({
    page,
  }: {
    page: Page;
  }) => {
    const member = harness.members[0];
    const now = new Date();
    const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
    const year = target.getUTCFullYear();
    const month = target.getUTCMonth() + 1;
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    const rawMonthLabel = new Intl.DateTimeFormat("it-IT", {
      month: "long",
      year: "numeric",
    }).format(target);
    const monthLabel = rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1);
    const at = (day: number) => new Date(Date.UTC(year, month - 1, day, 12)).toISOString();

    const crowded = ["QA calendario A", "QA calendario B", "QA calendario C", "QA calendario D"];
    const inserted = await harness.db.from("events").insert([
      ...crowded.map((title) => ({
        organizer_id: member.id,
        title,
        starts_at: at(5),
      })),
      {
        organizer_id: harness.members[1].id,
        title: "QA calendario giorno dopo",
        starts_at: at(6),
        ends_at: at(7),
      },
      {
        organizer_id: member.id,
        title: "QA evento in corso",
        starts_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      },
      {
        organizer_id: member.id,
        title: "QA evento passato",
        starts_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      },
    ]);
    expect(inserted.error).toBeNull();

    await signInBotPage(page, member, harness.db);
    await page.goto(`/events?month=${monthKey}`);

    const calendar = page.locator(".event-calendar-panel");
    await expect(calendar.locator("#event-calendar-title")).toHaveText(monthLabel);
    // Three chips fit in the crowded cell; the fourth is represented by the overflow link.
    const day = calendar.locator(`td.calendar-cell:has(time[datetime="${monthKey}-05"])`);
    await expect(day.locator(".calendar-chip")).toHaveCount(3);
    await expect(day.getByRole("link", { name: "+1 altri" })).toBeVisible();
    const continued = calendar.locator(`td.calendar-cell:has(time[datetime="${monthKey}-07"])`);
    await expect(continued.locator(".calendar-chip-continues")).toContainText(
      "QA calendario giorno dopo",
    );
    await expect(day.locator("a.calendar-day-link")).toHaveAttribute("data-sfx", "click");

    const ownAccent = await day.locator(".calendar-chip").first().getAttribute("style");
    const otherAccent = await continued.locator(".calendar-chip").first().getAttribute("style");
    expect(ownAccent).toContain("--member-accent:");
    expect(otherAccent).toContain("--member-accent:");
    expect(ownAccent).not.toEqual(otherAccent);

    await day.locator("a.calendar-day-link").click();
    const detail = calendar.locator(".calendar-day-detail");
    await expect(detail).toContainText("4 eventi");
    for (const title of crowded) await expect(detail).toContainText(title);
    await expect(detail.locator(".calendar-day-row .calendar-avatar")).toHaveCount(4);

    // Future events live only in the grid, never in the list below.
    const list = page.locator(".events-list-panel");
    await expect(list).not.toContainText("QA calendario");
    await expect(list.locator(".events-list-section").first()).toContainText("QA evento in corso");
    await expect(list.locator(".events-list-history")).toContainText("QA evento passato");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(calendar.locator(".calendar-chips").first()).toBeHidden();
    await expect(calendar.locator(".calendar-ticks").first()).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });

    await calendar.getByRole("link", { name: "Mese successivo" }).click();
    await expect(page).toHaveURL(/month=/);
    await expect(calendar.locator("#event-calendar-title")).not.toHaveText(monthLabel);
  });

  test("the check-in page links back to its event", async ({ page }: { page: Page }) => {
    const member = harness.members[0];
    const created = await harness.db
      .from("events")
      .insert({
        organizer_id: member.id,
        title: "QA check-in back link",
        starts_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
      .select("id")
      .single();
    expect(created.error).toBeNull();
    const eventId = unwrap(created).id;

    await signInBotPage(page, member, harness.db);
    await page.goto(`/events/${eventId}/check-in`);
    await expect(page.getByRole("link", { name: /Torna all.evento/ })).toHaveAttribute(
      "href",
      `/events/${eventId}`,
    );
  });

  test("the Home widget opens the wheel and keeps its state after a refresh", async ({ page }: { page: Page }) => {
    const member = harness.members[0];
    // Visual order: gains alternate with losses/special outcomes.
    const outcomes = [
      "double", "minus10", "plus50", "minus25", "jackpot",
      "minus50", "plus25", "half", "plus10", "bankrupt",
    ];

    await signInBotPage(page, member, harness.db);
    await page.goto("/");
    const widget = page.locator(".fortune-widget");
    await expect(widget).toHaveClass(/is-available/);
    await expect(widget).toContainText("Giro disponibile!");
    await widget.click();
    await expect(page).toHaveURL(/\/ruota$/);
    await expect(page.locator("h1")).toContainText("Ti senti fortunata");
    await expect(page.locator("body")).toContainText("Audentes (S)Fortuna iuvat!");

    // Delay the trusted result so an early ratchet tick would be visible even
    // against a fast local stack, then compare sound and visual start times.
    const wheelRoute = /\/ruota(?:\?|$)/;
    await page.route(wheelRoute, async (route) => {
      if (route.request().method() === "POST") {
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      await route.continue();
    });
    await page.evaluate(() => {
      const timing = { sounds: [] as number[], motion: [] as number[] };
      (window as unknown as { wheelTiming: typeof timing }).wheelTiming = timing;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (
        ...args: Parameters<AudioBufferSourceNode["start"]>
      ) {
        timing.sounds.push(performance.now());
        return start.apply(this, args);
      };
      const wheel = document.querySelector<HTMLElement>(".fortune-wheel");
      if (!wheel) return;
      const initial = wheel.style.transform;
      new MutationObserver(() => {
        if (wheel.style.transform !== initial) timing.motion.push(performance.now());
      }).observe(wheel, { attributes: true, attributeFilter: ["style"] });
    });

    const spinButton = page.getByRole("button", { name: "GIRA LA RUOTA" });
    await spinButton.click();
    await expect(page.locator(".fortune-result")).toBeVisible({ timeout: 12_000 });
    await page.unroute(wheelRoute);

    const timing = await page.evaluate(
      () =>
        (window as unknown as { wheelTiming: { sounds: number[]; motion: number[] } })
          .wheelTiming,
    );
    expect(timing.motion.length).toBeGreaterThan(0);
    expect(timing.sounds.length).toBeGreaterThan(1);
    // The first sound is the button click; the first ratchet tick must not
    // precede the wheel's first visual movement.
    expect(timing.sounds[1]).toBeGreaterThanOrEqual(timing.motion[0] - 50);

    const stored = await harness.db
      .from("daily_wheel_spins")
      .select("outcome, delta, next_spin_at")
      .eq("user_id", member.id)
      .order("spun_at", { ascending: false })
      .limit(1);
    expect(stored.error).toBeNull();
    const outcome = stored.data?.[0].outcome as string;
    expect(outcomes).toContain(outcome);
    await expect(page.locator(".fortune-result")).toContainText(
      String(stored.data?.[0].delta ?? 0) === "0" ? "Nessuna variazione" : "Saldo aggiornato",
    );

    // The wheel must stop exactly on the slice chosen by the backend.
    const index = outcomes.indexOf(outcome);
    const expected = (360 - (index * 36 + 18)) % 360;
    const transform = await page.locator(".fortune-wheel").evaluate(
      (element) => (element as HTMLElement).style.transform,
    );
    const angle = Number(transform.match(/rotate\(([-\d.]+)deg\)/)?.[1] ?? "NaN");
    expect(((angle % 360) + 360) % 360).toBeCloseTo(expected, 3);

    await expect(spinButton).toBeDisabled();
    await expect(page.locator(".fortune-result-cooldown")).toContainText("Prossimo giro tra");

    await page.reload();
    await page.goto("/");
    await expect(page.locator(".fortune-widget")).not.toHaveClass(/is-available/);
    await expect(page.locator(".fortune-widget")).toContainText("Prossimo giro");
    await page.goto("/ruota");
    await expect(page.getByRole("button", { name: "GIRA LA RUOTA" })).toBeDisabled();
    await expect(page.locator(".fortune-result")).toContainText("Prossimo giro tra");
  });
});
