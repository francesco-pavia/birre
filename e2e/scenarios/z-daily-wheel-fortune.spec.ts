import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { ledger } from "../harness/fixtures";
import { createHarness, type Harness } from "../harness/scenario";

type SpinPayload = {
  id: string;
  outcome: string;
  segmentIndex: number;
  probability: number;
  balanceBefore: number;
  balanceAfter: number;
  delta: number;
  nextSpinAt: string;
};

function payloadOf(value: unknown): SpinPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Unexpected wheel RPC payload");
  }
  return value as SpinPayload;
}

test.describe("Ruota della Fortuna giornaliera", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(2);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("a spin records the outcome, pays once, and refuses a second spin", async () => {
    const member = harness.members[0];

    const spun = await member.client.rpc("spin_daily_wheel");
    expect(spun.error).toBeNull();
    const result = payloadOf(unwrap(spun));

    const stored = await harness.db
      .from("daily_wheel_spins")
      .select("*")
      .eq("user_id", member.id);
    expect(stored.error).toBeNull();
    expect(stored.data).toHaveLength(1);
    const row = stored.data?.[0];
    if (!row) throw new Error("Missing stored spin");
    expect(row.outcome).toBe(result.outcome);
    expect(row.delta).toBe(result.delta);
    expect(Number(row.probability)).toBeCloseTo(result.probability, 5);
    expect(new Date(row.next_spin_at).getTime()).toBeGreaterThan(
      new Date(row.spun_at).getTime() + 23 * 60 * 60 * 1000,
    );

    const payments = (await ledger(harness.db, member.id)).filter(
      (row) => row.reason === "wheel_fortune" && row.source_id === result.id,
    );
    if (result.delta === 0) {
      expect(payments).toHaveLength(0);
    } else {
      expect(payments).toHaveLength(1);
      expect(payments[0].amount).toBe(result.delta);
    }

    const second = await member.client.rpc("spin_daily_wheel");
    expect(second.error?.message).toContain("Giro giornaliero");
    expect(
      (await harness.db.from("daily_wheel_spins").select("id").eq("user_id", member.id)).data,
    ).toHaveLength(1);
  });

  test("the balance comes from the active month and a stale spin unlocks a new one", async () => {
    const member = harness.members[1];
    const adjusted = await harness.adminBot.client.rpc("adjust_member_birre", {
      p_user_id: member.id,
      p_amount: 500,
      p_note: "QA wheel balance",
    });
    expect(adjusted.error).toBeNull();

    const spun = await member.client.rpc("spin_daily_wheel");
    expect(spun.error).toBeNull();
    expect(payloadOf(unwrap(spun)).balanceBefore).toBe(500);

    // A second member's spin cannot be read through RLS by the first member.
    const visible = await harness.members[0].client
      .from("daily_wheel_spins")
      .select("id, user_id");
    expect(visible.error).toBeNull();
    expect(visible.data?.some((row) => row.user_id === member.id)).toBe(false);

    // Use a fresh member so the time-travelled row stays the newest one.
    const lateMember = harness.members[0];
    const staleSpin = await harness.db.from("daily_wheel_spins").insert({
      user_id: lateMember.id,
      spun_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      next_spin_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      outcome: "minus10",
      probability: 0.2,
      balance_before: 0,
      balance_after: -10,
      delta: -10,
      roll: 0.5,
    });
    expect(staleSpin.error).toBeNull();

    const reopened = await lateMember.client.rpc("spin_daily_wheel");
    expect(reopened.error).toBeNull();
    expect(
      (await harness.db.from("daily_wheel_spins").select("id").eq("user_id", lateMember.id)).data,
    ).toHaveLength(2);
  });
});
