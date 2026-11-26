import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { ledger, sumReason } from "../harness/fixtures";
import { createHarness, type Harness } from "../harness/scenario";

test.describe("events and membership", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("a shared check-in code pays each participant and the organizer once", async () => {
    const organizer = harness.members[0];
    const event = await harness.db
      .from("events")
      .insert({
        organizer_id: organizer.id,
        title: "QA cena",
        starts_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
      .select("id")
      .single();
    expect(event.error).toBeNull();
    const eventId = unwrap(event).id;

    const code = await organizer.client.rpc("get_event_checkin_code", { p_event_id: eventId });
    expect(code.error).toBeNull();
    const shortCode = (code.data as { shortCode: string }).shortCode;

    const participants = harness.members.slice(1);
    for (const bot of participants) {
      const checked = await bot.client.rpc("check_in_to_event", {
        p_event_id: eventId,
        p_code: shortCode,
      });
      expect(checked.error).toBeNull();

      const again = await bot.client.rpc("check_in_to_event", {
        p_event_id: eventId,
        p_code: shortCode,
      });
      expect(again.error).toBeNull();
    }

    for (const bot of participants) {
      expect(sumReason(await ledger(harness.db, bot.id), "event_checkin")).toBe(25);
    }
    expect(sumReason(await ledger(harness.db, organizer.id), "event_checkin_organizer")).toBe(
      25 * participants.length,
    );
  });

  test("a removed member loses access on the next request", async () => {
    const removed = harness.members[3];

    const before = await removed.client.rpc("get_my_games");
    expect(before.error).toBeNull();

    const removal = await harness.adminBot.client.rpc("remove_member", {
      p_user_id: removed.id,
    });
    expect(removal.error).toBeNull();

    const after = await removed.client.rpc("get_my_games");
    expect(after.error).not.toBeNull();

    const membership = await harness.db
      .from("memberships")
      .select("status")
      .eq("user_id", removed.id)
      .single();
    expect(unwrap(membership).status).toBe("removed");
  });
});
