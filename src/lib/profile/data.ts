import "server-only";

import { cache } from "react";

import type { Json, MemberRole } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { signProfilePhoto } from "./photos";

export type MemberProfileView = {
  id: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  role: MemberRole;
  joinedAt: string;
  score: number;
  position: number;
  team: string | null;
  badges: { seasonMonth: string; position: number; score: number }[];
  participation: {
    daily: number;
    teamContributions: number;
    games: number;
    streak: { current: number; best: number };
  };
};

function record(value: Json | undefined): Record<string, Json | undefined> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function num(value: Json | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

/** The group-facing profile of one active member. Never includes email or ledger. */
export async function getMemberProfile(userId: string): Promise<MemberProfileView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_member_profile", {
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);

  const row = record(data);
  if (!row) return null;

  const id = text(row.id);
  const displayName = text(row.displayName);
  const role = text(row.role);
  const joinedAt = text(row.joinedAt);

  if (!id || !displayName || !role || !joinedAt) return null;
  if (role !== "creator" && role !== "admin" && role !== "member") return null;

  const avatarPath = text(row.avatarPath);
  const badges = Array.isArray(row.badges)
    ? row.badges.flatMap((entry) => {
        const badge = record(entry);
        const seasonMonth = badge && text(badge.seasonMonth);
        if (!seasonMonth) return [];
        return [
          {
            seasonMonth,
            position: num(badge?.position),
            score: num(badge?.score),
          },
        ];
      })
    : [];

  const participationRow = record(row.participation);
  const streakRow = record(participationRow?.streak);

  return {
    id,
    displayName,
    bio: text(row.bio),
    avatarUrl: avatarPath ? await signProfilePhoto(avatarPath) : null,
    role,
    joinedAt,
    score: num(row.score),
    position: num(row.position),
    team: text(row.team),
    badges,
    participation: {
      daily: num(participationRow?.daily),
      teamContributions: num(participationRow?.teamContributions),
      games: num(participationRow?.games),
      streak: {
        current: num(streakRow?.current),
        best: num(streakRow?.best),
      },
    },
  };
}

/** Signed URL for one member's profile photo, reused across a render. */
export const getAvatarUrl = cache(async (userId: string): Promise<string | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data?.avatar_path ? await signProfilePhoto(data.avatar_path) : null;
});

/** Active members with their group-visible role, for directory and ranking labels. */
export async function getMemberDirectory(): Promise<
  { id: string; displayName: string; role: MemberRole }[]
> {
  const supabase = await createClient();

  const [memberships, profiles] = await Promise.all([
    supabase.from("memberships").select("user_id, role").eq("status", "active"),
    supabase.from("profiles").select("id, display_name"),
  ]);

  if (memberships.error) throw new Error(memberships.error.message);
  if (profiles.error) throw new Error(profiles.error.message);

  const roleById = new Map(memberships.data.map((row) => [row.user_id, row.role] as const));
  return profiles.data.flatMap((row) => {
    const role = roleById.get(row.id);
    if (!role) return [];
    return [{ id: row.id, displayName: row.display_name, role }];
  });
}
