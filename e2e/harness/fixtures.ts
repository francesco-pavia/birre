import type { Database } from "../../src/lib/supabase/database.types";
import type { Bot } from "./bots";
import type { Db } from "./env";

type DailyEntryInsert = Database["public"]["Tables"]["daily_pool_entries"]["Insert"];
type TeamEntryInsert = Database["public"]["Tables"]["team_challenge_entries"]["Insert"];

/** A valid 1x1 JPEG. The app re-encodes uploads server-side; tests only need a real image. */
export const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a" +
  "HBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAQAAAAAAAA" +
  "AAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQ" +
  "ACEQMRAD8AmAAf/9k=";

export function jpegFixture(): Buffer {
  return Buffer.from(JPEG_BASE64, "base64");
}

async function assertNoError(result: { error: { message: string } | null }): Promise<void> {
  if (result.error) throw result.error;
}

export async function uploadJpeg(db: Db, bucket: string, path: string): Promise<void> {
  const { error } = await db.storage.from(bucket).upload(path, jpegFixture(), {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (error) throw error;
}

export function zurichDate(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function deleteDailyActivities(db: Db, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await assertNoError(
    await db.from("daily_meme_votes").delete().in("activity_id", ids),
  );
  await assertNoError(await db.from("daily_memes").delete().in("activity_id", ids));
  await assertNoError(
    await db.from("daily_participations").delete().in("activity_id", ids),
  );
  // The ledger is append-only, so old rows stay. Each scenario uses distinct
  // bot ids and asserts only its own members' ledger.
  await assertNoError(await db.from("daily_activities").delete().in("id", ids));
}

/**
 * Replaces today's daily activity with a deterministic one of the requested
 * kind. All other pool entries are withdrawn only in the local test database.
 */
export async function forceDailyActivity(
  db: Db,
  bot: Bot,
  kind: Database["public"]["Enums"]["daily_activity_kind"],
  seed: Omit<DailyEntryInsert, "kind">,
): Promise<Record<string, unknown>> {
  const date = zurichDate();
  const current = await db.from("daily_activities").select("id").eq("activity_date", date);
  await assertNoError(current);
  await deleteDailyActivities(db, (current.data ?? []).map((row) => row.id));

  await assertNoError(await db.from("daily_pool_entries").update({ status: "withdrawn" }).neq("id", "00000000-0000-0000-0000-000000000000"));
  const entry = await db
    .from("daily_pool_entries")
    .insert({ ...seed, kind, status: "active", drawn_cycle: null })
    .select("id")
    .single();
  await assertNoError(entry);

  await assertNoError(
    await db.from("daily_pool_state").upsert({ kind, cycle: 1 }, { onConflict: "kind" }),
  );

  await assertNoError(await bot.client.rpc("ensure_daily_activity"));
  const activity = await bot.client.rpc("get_daily_activity");
  await assertNoError(activity);
  if (!activity.data) throw new Error("Daily activity was not drawn");
  return activity.data as Record<string, unknown>;
}

/** Replaces the open team week with one whose two challenges are known. */
export async function forceTeamWeek(
  db: Db,
  bot: Bot,
  head: Omit<TeamEntryInsert, "kind">,
  within: Omit<TeamEntryInsert, "kind">,
): Promise<string> {
  // A previous scenario may have finalised a week with the same Zurich start
  // and left assignments from deleted bots. Remove all week history in the
  // local stack so `ensure_current_team_week` assigns only this harness's bots.
  const none = "00000000-0000-0000-0000-000000000000";
  await assertNoError(await db.from("team_challenge_contributions").delete().neq("id", none));
  await assertNoError(await db.from("team_challenge_submissions").delete().neq("team_week_id", none));
  await assertNoError(await db.from("team_score_transactions").delete().neq("id", none));
  await assertNoError(await db.from("team_week_challenges").delete().neq("team_week_id", none));
  await assertNoError(await db.from("team_assignments").delete().neq("team_week_id", none));
  await assertNoError(await db.from("team_weeks").delete().neq("id", none));

  await assertNoError(
    await db
      .from("team_challenge_entries")
      .update({ status: "withdrawn" })
      .neq("id", "00000000-0000-0000-0000-000000000000"),
  );
  for (const entry of [
    { ...head, kind: "head_to_head" as const },
    { ...within, kind: "within_team" as const },
  ]) {
    await assertNoError(
      await db
        .from("team_challenge_entries")
        .insert({ ...entry, status: "active", drawn_cycle: null }),
    );
  }
  for (const kind of ["head_to_head", "within_team"] as const) {
    await assertNoError(
      await db.from("team_challenge_state").upsert({ kind, cycle: 1 }, { onConflict: "kind" }),
    );
  }

  const week = await bot.client.rpc("ensure_current_team_week");
  await assertNoError(week);
  if (!week.data) throw new Error("Team week was not created");
  return week.data;
}

export type LedgerRow = Database["public"]["Tables"]["point_transactions"]["Row"];

export async function ledger(db: Db, userId: string): Promise<LedgerRow[]> {
  const result = await db
    .from("point_transactions")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  await assertNoError(result);
  return result.data ?? [];
}

export function sumReason(
  rows: LedgerRow[],
  reason: Database["public"]["Enums"]["point_reason"],
): number {
  return rows.filter((row) => row.reason === reason).reduce((total, row) => total + row.amount, 0);
}

export function net(rows: LedgerRow[]): number {
  return rows.reduce((total, row) => total + row.amount, 0);
}
