import { expect, test } from "@playwright/test";

import { unwrap } from "../harness/env";
import { forceTeamWeek, ledger, sumReason } from "../harness/fixtures";
import { createHarness, membersOfTeam, teamOf, type Harness } from "../harness/scenario";
import { finishCurrentWeek } from "../harness/time";

async function seeds(harness: Harness) {
  const author = harness.members[0];
  return [
    {
      created_by: author.id,
      objective: "QA testa a testa",
      form: "numeric" as const,
      evidence: "numeric_result" as const,
      unit: "passi",
    },
    {
      created_by: author.id,
      objective: "QA dentro squadra",
      form: "numeric" as const,
      evidence: "numeric_result" as const,
      unit: "passi",
      target: 100,
      require_all_members: false,
    },
  ] as const;
}

async function approveAll(harness: Harness, weekId: string): Promise<void> {
  const contributions = await harness.adminBot.client.rpc("list_team_contribution_reviews");
  expect(contributions.error).toBeNull();
  for (const row of contributions.data ?? []) {
    const reviewed = await harness.adminBot.client.rpc("review_team_contribution", {
      p_contribution_id: row.contribution_id,
      p_approved: true,
      p_note: null,
    });
    expect(reviewed.error).toBeNull();
  }

  const results = await harness.adminBot.client.rpc("list_team_challenge_reviews");
  expect(results.error).toBeNull();
  for (const row of (results.data ?? []).filter((item) => item.kind === "within_team")) {
    const reviewed = await harness.adminBot.client.rpc("review_team_challenge", {
      p_team_week_id: weekId,
      p_kind: row.kind,
      p_team: row.team,
      p_approved: true,
      p_note: null,
    });
    expect(reviewed.error).toBeNull();
  }
}

async function teamPoints(harness: Harness, weekId: string) {
  const result = await harness.db
    .from("team_score_transactions")
    .select("team, points, reason")
    .eq("team_week_id", weekId);
  expect(result.error).toBeNull();
  return result.data ?? [];
}

test.describe("weekly team challenges", { tag: "@deep" }, () => {
  let harness: Harness;

  test.beforeEach(async () => {
    harness = await createHarness(4);
  });

  test.afterEach(async () => {
    if (harness) await harness.cleanup();
  });

  test("approved contributions and within-team results pay each member their team total", async () => {
    const [head, within] = await seeds(harness);
    const weekId = await forceTeamWeek(harness.db, harness.adminBot, head, within);
    const birre = await membersOfTeam(weekId, "birre", harness.db);
    const salsicce = await membersOfTeam(weekId, "salsicce", harness.db);
    expect(birre.length).toBeGreaterThan(0);
    expect(salsicce.length).toBeGreaterThan(0);

    for (const [bot, value] of [
      [harness.bots.find((bot) => bot.id === birre[0]), 60],
      [harness.bots.find((bot) => bot.id === salsicce[0]), 30],
    ] as const) {
      if (!bot) throw new Error("Team member not found");
      const contributed = await bot.client.rpc("submit_team_contribution", {
        p_team_week_id: weekId,
        p_value: value,
        p_note: null,
      });
      expect(contributed.error).toBeNull();
    }

    for (const teamMemberId of [birre[0], salsicce[0]]) {
      const bot = harness.bots.find((bot) => bot.id === teamMemberId);
      if (!bot) throw new Error("Team member not found");
      const submitted = await bot.client.rpc("submit_team_result", {
        p_team_week_id: weekId,
        p_kind: "within_team",
        p_result_value: 100,
        p_note: null,
        p_proof_path: null,
      });
      expect(submitted.error).toBeNull();
    }

    await approveAll(harness, weekId);

    const points = await teamPoints(harness, weekId);
    expect(points.filter((row) => row.reason === "within_team" && row.points === 200)).toHaveLength(
      2,
    );
    const headAward = points.find((row) => row.reason === "head_to_head");
    expect(headAward?.team).toBe("birre");
    expect(headAward?.points).toBe(200);

    await finishCurrentWeek(harness.raw, harness.adminBot);

    for (const bot of harness.bots) {
      const team = await teamOf(weekId, bot.id, harness.db);
      const expected = team === "birre" ? 400 : 200;
      expect(sumReason(await ledger(harness.db, bot.id), "team_week_reward")).toBe(expected);
    }
  });

  test("equal head-to-head totals award 200 points to both teams", async () => {
    const [head, within] = await seeds(harness);
    const weekId = await forceTeamWeek(harness.db, harness.adminBot, head, within);
    const birre = await membersOfTeam(weekId, "birre", harness.db);
    const salsicce = await membersOfTeam(weekId, "salsicce", harness.db);

    for (const teamMemberId of [birre[0], salsicce[0]]) {
      const bot = harness.bots.find((bot) => bot.id === teamMemberId);
      if (!bot) throw new Error("Team member not found");
      const contributed = await bot.client.rpc("submit_team_contribution", {
        p_team_week_id: weekId,
        p_value: 50,
        p_note: null,
      });
      expect(contributed.error).toBeNull();
    }
    await approveAll(harness, weekId);

    const points = await teamPoints(harness, weekId);
    expect(points.filter((row) => row.reason === "head_to_head")).toHaveLength(2);
    expect(points.filter((row) => row.reason === "head_to_head").every((row) => row.points === 200)).toBe(
      true,
    );

    await finishCurrentWeek(harness.raw, harness.adminBot);
    const week = await harness.db.from("team_weeks").select("status").eq("id", weekId).single();
    expect(unwrap(week).status).toBe("finalized");
  });

  test("no approved contributions pay no head-to-head points", async () => {
    const [head, within] = await seeds(harness);
    const weekId = await forceTeamWeek(harness.db, harness.adminBot, head, within);
    await finishCurrentWeek(harness.raw, harness.adminBot);

    const points = await teamPoints(harness, weekId);
    expect(points.filter((row) => row.reason === "head_to_head")).toHaveLength(0);
  });
});
