import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react";
import { redirect } from "next/navigation";

import { createAdminClient } from "@/lib/supabase/admin";
import type {
  InvitationKind,
  MemberRole,
  MembershipStatus,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type ProfileSummary = {
  displayName: string;
  bio: string | null;
  avatarPath: string | null;
};

export type MembershipSummary = {
  role: MemberRole;
  status: MembershipStatus;
  joinedAt: string;
};

export type Identity = {
  userId: string;
  email: string | null;
  profile: ProfileSummary | null;
  membership: MembershipSummary | null;
};

/**
 * Session identity plus profile and membership. Returns null only when there
 * is no authenticated Supabase user.
 */
export const getIdentity = cache(async (): Promise<Identity | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const [profileResult, membershipResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, bio, avatar_path")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("role, status, joined_at")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profileResult.error) throw new Error(profileResult.error.message);
  if (membershipResult.error) throw new Error(membershipResult.error.message);

  const profile = profileResult.data;
  const membership = membershipResult.data;

  return {
    userId: user.id,
    email: user.email ?? null,
    profile: profile
      ? {
          displayName: profile.display_name,
          bio: profile.bio,
          avatarPath: profile.avatar_path,
        }
      : null,
    membership: membership
      ? {
          role: membership.role,
          status: membership.status,
          joinedAt: membership.joined_at,
        }
      : null,
  };
});

/** Require any authenticated user, even one without active membership. */
export const requireIdentity = cache(async (): Promise<Identity> => {
  const identity = await getIdentity();
  if (!identity) redirect("/login");
  return identity;
});

/** Require an active group member. This is the gate for all group screens. */
export const requireMember = cache(async () => {
  const identity = await requireIdentity();
  const membership = identity.membership;

  if (!membership || membership.status !== "active") {
    redirect("/onboarding");
  }

  return { ...identity, membership };
});

/** Require the Creator or an Administrator. */
export const requireAdmin = cache(async () => {
  const identity = await requireMember();

  if (identity.membership.role !== "creator" && identity.membership.role !== "admin") {
    redirect("/");
  }

  return identity;
});

export type OnboardingContext = {
  identity: Identity;
  creatorEligible: boolean;
};

/**
 * Onboarding is available only to the email in CREATOR_EMAIL before a Creator
 * exists, or to an authenticated user holding a valid invitation token.
 */
export const getOnboardingContext = cache(async (): Promise<OnboardingContext> => {
  const identity = await requireIdentity();

  if (identity.membership?.status === "active") {
    redirect("/");
  }

  const creatorEmail = process.env.CREATOR_EMAIL?.trim().toLowerCase();
  const userEmail = identity.email?.trim().toLowerCase();
  const matchesCreatorEmail = Boolean(creatorEmail && userEmail && userEmail === creatorEmail);

  return {
    identity,
    creatorEligible: matchesCreatorEmail && !(await creatorExists()),
  };
});

export const creatorExists = cache(async (): Promise<boolean> => {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("memberships")
    .select("user_id")
    .eq("role", "creator")
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return Boolean(data);
});

export type InvitationPreview = {
  id: string;
  kind: InvitationKind;
  email: string | null;
  status: "valid" | "revoked" | "used";
};

/**
 * Look up an invitation by its raw token. The token is hashed immediately and
 * never stored. Uses the admin client because the visitor may not be signed in.
 */
export const getInvitationPreview = cache(
  async (token: string): Promise<InvitationPreview | null> => {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("invitations")
      .select("id, kind, email, revoked_at, redeemed_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return {
      id: data.id,
      kind: data.kind,
      email: data.email,
      status:
        data.revoked_at !== null
          ? "revoked"
          : data.redeemed_at !== null
            ? "used"
            : "valid",
    };
  },
);
