import type { Database } from "../../src/lib/supabase/database.types";
import type { Bot } from "./bots";
import { unwrap, type Db } from "./env";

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

/**
 * Creates a fresh, open team week with deterministic assignments and two known
 * challenges. A dedicated week avoids colliding with append-only score rows
 * left by earlier scenarios; `ensure_current_team_week` is covered by smoke.
 */
export async function forceTeamWeek(
  db: Db,
  bots: Bot[],
  head: Omit<TeamEntryInsert, "kind">,
  within: Omit<TeamEntryInsert, "kind">,
): Promise<string> {
  const week = await db
    .from("team_weeks")
    .insert({
      starts_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      status: "open",
    })
    .select("id")
    .single();
  await assertNoError(week);
  const weekId = unwrap(week).id;

  await assertNoError(
    await db.from("team_assignments").insert(
      bots.map((bot, index) => ({
        team_week_id: weekId,
        user_id: bot.id,
        team: index % 2 === 0 ? ("birre" as const) : ("salsicce" as const),
      })),
    ),
  );

  for (const entry of [
    { ...head, kind: "head_to_head" as const },
    { ...within, kind: "within_team" as const },
  ]) {
    const inserted = await db
      .from("team_challenge_entries")
      .insert({ ...entry, status: "active", drawn_cycle: null })
      .select("id")
      .single();
    await assertNoError(inserted);

    await assertNoError(
      await db.from("team_week_challenges").insert({
        team_week_id: weekId,
        kind: entry.kind,
        pool_entry_id: unwrap(inserted).id,
        objective: entry.objective,
        form: entry.form,
        evidence: entry.evidence,
        unit: entry.unit ?? null,
        target: entry.target ?? null,
        require_all_members: "require_all_members" in entry ? entry.require_all_members : false,
      }),
    );
  }

  return weekId;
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
