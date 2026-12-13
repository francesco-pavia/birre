import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { signInBotPage } from "../harness/bots";
import { unwrap } from "../harness/env";
import { forceDailyActivity, ledger, sumReason, uploadJpeg, zurichDate } from "../harness/fixtures";
import { createHarness, type Harness } from "../harness/scenario";
import { closeDueActivity } from "../harness/time";

import { DEFAULT_CAPTION_STYLE } from "../../src/lib/daily/meme-caption-types";

test.describe("daily activities", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("a poll closes early, keeps one vote per member and pays the plurality bonus", async () => {
    const author = harness.members[0];
    const activity = await forceDailyActivity(harness.db, harness.adminBot, "poll", {
      created_by: author.id,
      title: "QA sondaggio",
      options: ["Birre", "Salsicce"],
    });
    const activityId = activity.id as string;

    // The first bot changes its mind; only the first vote is rewarded.
    const first = harness.bots[0];
    expect(
      (await first.client.rpc("vote_daily_poll", { p_activity_id: activityId, p_option_index: 1 }))
        .error,
    ).toBeNull();
    expect(
      (await first.client.rpc("vote_daily_poll", { p_activity_id: activityId, p_option_index: 0 }))
        .error,
    ).toBeNull();

    for (const bot of harness.bots.slice(1)) {
      const vote = await bot.client.rpc("vote_daily_poll", {
        p_activity_id: activityId,
        p_option_index: 0,
      });
      expect(vote.error).toBeNull();
    }

    const closed = await harness.db
      .from("daily_activities")
      .select("status")
      .eq("id", activityId)
      .single();
    expect(unwrap(closed).status).toBe("closed");

    for (const bot of harness.bots) {
      const rows = await ledger(harness.db, bot.id);
      expect(sumReason(rows, "daily_poll_vote")).toBe(25);
      expect(sumReason(rows, "daily_poll_bonus")).toBe(25);
    }
  });

  test("a tied poll closes without a bonus", async () => {
    const author = harness.members[0];
    const activity = await forceDailyActivity(harness.db, harness.adminBot, "poll", {
      created_by: author.id,
      title: "QA pareggio",
      options: ["Birre", "Salsicce"],
    });
    const activityId = activity.id as string;

    for (const [index, bot] of harness.bots.slice(0, 4).entries()) {
      const vote = await bot.client.rpc("vote_daily_poll", {
        p_activity_id: activityId,
        p_option_index: index % 2,
      });
      expect(vote.error).toBeNull();
    }

    await closeDueActivity(harness.raw, harness.adminBot);

    for (const bot of harness.bots.slice(0, 4)) {
      const rows = await ledger(harness.db, bot.id);
      expect(sumReason(rows, "daily_poll_vote")).toBe(25);
      expect(sumReason(rows, "daily_poll_bonus")).toBe(0);
    }
  });

  test("a photo hides the answer until close and pays correct guesses 50 Birre", async () => {
    const author = harness.members[0];
    const photoPath = `${randomUUID()}.jpg`;
    await uploadJpeg(harness.db, "daily-photos", photoPath);

    const activity = await forceDailyActivity(harness.db, harness.adminBot, "photo", {
      created_by: author.id,
      title: "QA foto del giorno",
      photo_path: photoPath,
      answer_month: 6,
      answer_year: 2024,
    });
    const activityId = activity.id as string;

    for (const [bot, month, year] of [
      [harness.members[0], 6, 2024],
      [harness.members[1], 6, 2024],
      [harness.members[2], 1, 2020],
    ] as const) {
      const guess = await bot.client.rpc("guess_daily_photo", {
        p_activity_id: activityId,
        p_month: month,
        p_year: year,
      });
      expect(guess.error).toBeNull();
    }

    const open = await harness.adminBot.client.rpc("get_daily_activity");
    expect(open.error).toBeNull();
    expect((open.data as Record<string, unknown>).answerMonth).toBeNull();

    await closeDueActivity(harness.raw, harness.adminBot);

    const closed = await harness.adminBot.client.rpc("get_daily_activity");
    expect(closed.error).toBeNull();
    const payload = closed.data as Record<string, unknown>;
    expect(payload.answerMonth).toBe(6);
    expect(payload.answerYear).toBe(2024);

    for (const bot of [harness.members[0], harness.members[1]]) {
      expect(sumReason(await ledger(harness.db, bot.id), "daily_photo_correct")).toBe(50);
    }
    expect(sumReason(await ledger(harness.db, harness.members[2].id), "daily_photo_correct")).toBe(0);
  });

  test("a rejected custom completion can be resubmitted and approved once", async () => {
    const author = harness.members[0];
    const activity = await forceDailyActivity(harness.db, harness.adminBot, "custom", {
      created_by: author.id,
      title: "QA sfida con revisione",
      challenge_form: "numeric",
      challenge_evidence: "numeric_result",
      challenge_objective: "Fai 10 passi",
      challenge_unit: "passi",
      challenge_target: 10,
      challenge_reward: 50,
    });
    const activityId = activity.id as string;

    const first = await author.client.rpc("submit_daily_challenge", {
      p_activity_id: activityId,
      p_value: 12,
      p_note: null,
      p_proof_path: null,
    });
    expect(first.error).toBeNull();

    const rejected = await harness.adminBot.client.rpc("review_daily_challenge", {
      p_activity_id: activityId,
      p_user_id: author.id,
      p_approved: false,
      p_note: "Riprova",
    });
    expect(rejected.error).toBeNull();
    expect(sumReason(await ledger(harness.db, author.id), "daily_custom_reward")).toBe(0);

    const resubmitted = await author.client.rpc("submit_daily_challenge", {
      p_activity_id: activityId,
      p_value: 13,
      p_note: null,
      p_proof_path: null,
    });
    expect(resubmitted.error).toBeNull();

    const approved = await harness.adminBot.client.rpc("review_daily_challenge", {
      p_activity_id: activityId,
      p_user_id: author.id,
      p_approved: true,
      p_note: null,
    });
    expect(approved.error).toBeNull();
    expect(sumReason(await ledger(harness.db, author.id), "daily_custom_reward")).toBe(50);
  });

  test("memes are anonymous until close, cannot be self-voted and pay per vote", async () => {
    const templatePath = `${randomUUID()}.jpg`;
    await uploadJpeg(harness.db, "meme-templates", templatePath);

    const activity = await forceDailyActivity(harness.db, harness.adminBot, "meme", {
      created_by: harness.members[0].id,
      title: "QA meme del giorno",
      meme_path: templatePath,
    });
    const activityId = activity.id as string;

    for (const [index, bot] of harness.members.slice(0, 3).entries()) {
      const path = `${randomUUID()}.jpg`;
      await uploadJpeg(harness.db, "meme-submissions", path);
      const submitted = await bot.client.rpc("submit_daily_meme", {
        p_activity_id: activityId,
        p_object_path: path,
        p_captions: [
          {
            ...DEFAULT_CAPTION_STYLE,
            text: `Testa ${index}`,
            x: 30 + index * 15,
            y: 25,
            rotation: index * 10,
          },
          { ...DEFAULT_CAPTION_STYLE, text: "QA", y: 85, color: "coral" },
        ],
      });
      expect(submitted.error).toBeNull();
    }

    const open = await harness.members[0].client.rpc("get_daily_activity");
    const openMemes = (open.data as Record<string, unknown>).memes as Record<string, unknown>[];
    expect(openMemes.every((meme) => meme.authorName === undefined || meme.authorName === null)).toBe(
      true,
    );

    const own = await harness.db
      .from("daily_memes")
      .select("id")
      .eq("activity_id", activityId)
      .eq("user_id", harness.members[0].id)
      .single();
    expect(own.error).toBeNull();
    const selfVote = await harness.members[0].client.rpc("vote_daily_meme", {
      p_activity_id: activityId,
      p_meme_id: own.data?.id ?? "",
    });
    expect(selfVote.error).not.toBeNull();

    const voters = [
      [harness.members[0], 1],
      [harness.members[1], 2],
      [harness.members[2], 0],
      [harness.adminBot, 0],
    ] as const;
    for (const [voter, target] of voters) {
      const ids = await harness.db
        .from("daily_memes")
        .select("id")
        .eq("activity_id", activityId);
      const targetId = unwrap(ids)[target].id;
      const vote = await voter.client.rpc("vote_daily_meme", {
        p_activity_id: activityId,
        p_meme_id: targetId,
      });
      expect(vote.error).toBeNull();
    }

    await closeDueActivity(harness.raw, harness.adminBot);

    expect(sumReason(await ledger(harness.db, harness.members[0].id), "daily_meme_vote")).toBe(20);
    expect(sumReason(await ledger(harness.db, harness.members[1].id), "daily_meme_vote")).toBe(10);
    expect(sumReason(await ledger(harness.db, harness.members[2].id), "daily_meme_vote")).toBe(10);

    const closed = await harness.members[0].client.rpc("get_daily_activity");
    const closedMemes = (closed.data as Record<string, unknown>).memes as Record<string, unknown>[];
    expect(closedMemes.some((meme) => typeof meme.authorName === "string")).toBe(true);
  });

  test("Home hero shows the meme template like Foto del giorno", async ({
    page,
  }: {
    page: Page;
  }) => {
    const templatePath = `${randomUUID()}.jpg`;
    await uploadJpeg(harness.db, "meme-templates", templatePath);
    await forceDailyActivity(harness.db, harness.adminBot, "meme", {
      created_by: harness.members[0].id,
      title: "QA meme hero",
      meme_path: templatePath,
    });

    await signInBotPage(page, harness.members[0], harness.db);

    const hero = page.locator(".daily-hero");
    await expect(hero.getByRole("heading", { name: "QA meme hero" })).toBeVisible();
    const image = hero.getByRole("img", { name: "Template del meme del giorno" });
    await expect(image).toBeVisible();
    await expect(image).toHaveClass(/daily-hero-photo/);
    await expect(image).toHaveCSS("object-fit", "cover");
    await expect(image).toHaveAttribute("src", /meme-templates/);
    await expect(hero).toContainText("10 🍺 per ogni voto ricevuto");
    await expect(hero).not.toContainText("25 🍺 per votare");
  });

  test("five consecutive participations pay 50 Birre and show both streaks", async ({
    page,
  }: {
    page: Page;
  }) => {
    const member = harness.members[0];

    // Bots are created today; move this member's membership start back so the
    // seeded participation days are eligible for the derived streak.
    const membership = await harness.raw
      .from("memberships")
      .update({ joined_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() })
      .eq("user_id", member.id);
    expect(membership.error).toBeNull();

    const today = zurichDate();
    const pastDay = (offset: number): string => {
      const date = new Date(`${today}T12:00:00Z`);
      date.setUTCDate(date.getUTCDate() - offset);
      return date.toISOString().slice(0, 10);
    };

    // A retry reuses the same dates, so clear this scenario's past activities
    // first. Cascading deletes remove their participations too.
    const cleanup = await harness.raw
      .from("daily_activities")
      .delete()
      .in("activity_date", [1, 2, 3, 4].map(pastDay))
      .like("title", "QA serie %");
    expect(cleanup.error).toBeNull();

    // One pool entry is enough for the four historical activities.
    const entry = await harness.db
      .from("daily_pool_entries")
      .insert({
        kind: "poll",
        created_by: harness.adminBot.id,
        title: "QA serie storica",
        options: ["A", "B"],
      })
      .select("id")
      .single();
    const entryId = unwrap(entry).id as string;

    for (let offset = 4; offset >= 1; offset -= 1) {
      const day = pastDay(offset);
      const activity = await harness.raw
        .from("daily_activities")
        .insert({
          activity_date: day,
          kind: "poll",
          pool_entry_id: entryId,
          title: `QA serie ${day}`,
          options: ["A", "B"],
          status: "closed",
          opens_at: `${day}T12:00:00Z`,
          closes_at: `${day}T23:00:00Z`,
          closed_at: `${day}T23:00:00Z`,
        })
        .select("id")
        .single();
      expect(activity.error).toBeNull();
      const participation = await harness.raw.from("daily_participations").insert({
        activity_id: unwrap(activity).id as string,
        user_id: member.id,
        option_index: 0,
      });
      expect(participation.error).toBeNull();
    }

    const activity = await forceDailyActivity(harness.db, harness.adminBot, "poll", {
      created_by: harness.adminBot.id,
      title: "QA serie quinto giorno",
      options: ["A", "B"],
    });
    const vote = await member.client.rpc("vote_daily_poll", {
      p_activity_id: activity.id as string,
      p_option_index: 0,
    });
    expect(vote.error).toBeNull();

    // The fifth participation credits the bonus immediately, before close.
    const rows = await ledger(harness.db, member.id);
    expect(sumReason(rows, "streak_bonus")).toBe(50);

    await closeDueActivity(harness.raw, harness.adminBot);

    await signInBotPage(page, member, harness.db);
    await page.goto("/profile");
    await expect(page.locator(".profile-stats")).toContainText("5 giorni / 5 giorni");
    await expect(page.getByText("Serie attuale / record")).toBeVisible();

    await page.goto(`/profile/${member.id}`);
    await expect(page.locator(".profile-stats")).toContainText("Serie attuale / record");
    await expect(
      page.locator(".settings-facts").getByText("Serie attuale", { exact: true }),
    ).toBeVisible();
    await expect(
      page.locator(".settings-facts").getByText("Serie record", { exact: true }),
    ).toBeVisible();
  });
});
