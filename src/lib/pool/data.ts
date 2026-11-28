import "server-only";

import { cache } from "react";

import { signDailyPhotoUrl, signMemeTemplateUrl } from "@/lib/daily/photos";
import type { PoolEntryStatus } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type PoolEntryView = {
  id: string;
  source: "daily" | "team";
  kind: string;
  label: string;
  status: PoolEntryStatus;
  drawnCycle: number | null;
  options: string[] | null;
  form: string | null;
  evidence: string | null;
  unit: string | null;
  target: number | null;
  reward: number | null;
  requireAllMembers: boolean;
  photo: boolean;
  photoUrl: string | null;
  author: string | null;
};

/** The viewer's own entries, editable only until their first draw. */
async function loadMyPoolEntries(): Promise<PoolEntryView[]> {
  const supabase = await createClient();

  const [daily, team] = await Promise.all([
    supabase
      .from("daily_pool_entries")
      .select(
        "id, kind, title, options, status, drawn_cycle, challenge_form, challenge_evidence, challenge_objective, challenge_unit, challenge_target, challenge_reward, photo_path, meme_path",
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("team_challenge_entries")
      .select(
        "id, kind, objective, form, evidence, unit, target, require_all_members, status, drawn_cycle",
      )
      .order("created_at", { ascending: false }),
  ]);

  if (daily.error) throw new Error(daily.error.message);
  if (team.error) throw new Error(team.error.message);

  const fromDaily: PoolEntryView[] = await Promise.all(
    daily.data.map(async (entry) => {
      const imagePath = entry.kind === "meme" ? entry.meme_path : entry.photo_path;
      const photoUrl = imagePath
        ? entry.kind === "meme"
          ? await signMemeTemplateUrl(imagePath)
          : await signDailyPhotoUrl(imagePath)
        : null;

      return {
        id: entry.id,
        source: "daily",
        kind: entry.kind,
        label: entry.challenge_objective ?? entry.title,
        status: entry.status,
        drawnCycle: entry.drawn_cycle,
        options: entry.options,
        form: entry.challenge_form,
        evidence: entry.challenge_evidence,
        unit: entry.challenge_unit,
        target: entry.challenge_target,
        reward: entry.challenge_reward,
        requireAllMembers: false,
        photo: imagePath !== null,
        photoUrl,
        author: null,
      };
    }),
  );

  const fromTeam: PoolEntryView[] = team.data.map((entry) => ({
    id: entry.id,
    source: "team",
    kind: entry.kind,
    label: entry.objective,
    status: entry.status,
    drawnCycle: entry.drawn_cycle,
    options: null,
    form: entry.form,
    evidence: entry.evidence,
    unit: entry.unit,
    target: entry.target,
    reward: null,
    requireAllMembers: entry.require_all_members,
    photo: false,
    photoUrl: null,
    author: null,
  }));

  return [...fromDaily, ...fromTeam];
}

/** Administrator view of every active or withdrawn pool entry. */
async function loadAdminPoolEntries(): Promise<PoolEntryView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_admin_pool_entries");
  if (error) throw new Error(error.message);

  return data.map((row) => ({
    id: row.entry_id,
    source: row.source === "team" ? "team" : "daily",
    kind: row.kind,
    label: row.label,
    status: row.status,
    drawnCycle: row.drawn_cycle,
    options: null,
    form: null,
    evidence: null,
    unit: null,
    target: null,
    reward: null,
    requireAllMembers: false,
    photo: false,
    photoUrl: null,
    author: row.author,
  }));
}

export const getMyPoolEntries = cache(loadMyPoolEntries);
export const getAdminPoolEntries = cache(loadAdminPoolEntries);
