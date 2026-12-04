import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { getPendingChallengeReviews } from "@/lib/daily/review";
import {
  getPendingTeamContributionReviews,
  getPendingTeamReviews,
} from "@/lib/team/review";

export type NavNotificationCounts = { games: number; events: number; admin: number };

async function loadSectionReadAt(
  section: "events" | "admin" | "cronache",
): Promise<string | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from("section_reads")
      .select("read_at")
      .eq("user_id", user.id)
      .eq("section", section)
      .maybeSingle();

    if (error) {
      console.error("[notifications] section read marker failed", {
        section,
        code: error.code,
        message: error.message,
      });
      return null;
    }
    return data?.read_at ?? null;
  } catch (cause) {
    console.error("[notifications] section read marker unavailable", {
      section,
      message: cause instanceof Error ? cause.message : "unknown",
    });
    return null;
  }
}

export const getEventsReadAt = cache(() => loadSectionReadAt("events"));
export const getAdminReviewsReadAt = cache(() => loadSectionReadAt("admin"));
export const getCronacheReadAt = cache(() => loadSectionReadAt("cronache"));

/** Published journals newer than the member's last visit (or join date). */
export const getCronacheNotificationCount = cache(async (): Promise<number> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return 0;

    const [readAt, membership] = await Promise.all([
      getCronacheReadAt(),
      supabase
        .from("memberships")
        .select("joined_at")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    const since = readAt ?? membership.data?.joined_at ?? new Date(0).toISOString();
    const { count, error } = await supabase
      .from("cronache")
      .select("*", { count: "exact", head: true })
      .eq("status", "published")
      .gt("published_at", since);

    if (error) {
      console.error("[notifications] cronache badge count failed", {
        code: error.code,
        message: error.message,
      });
      return 0;
    }
    return count ?? 0;
  } catch (cause) {
    console.error("[notifications] cronache badge unavailable", {
      message: cause instanceof Error ? cause.message : "unknown",
    });
    return 0;
  }
});

async function countUnseenAdminReviews(): Promise<number> {
  const readAt = await getAdminReviewsReadAt();
  const afterRead = (timestamp: string) =>
    readAt === null || new Date(timestamp) > new Date(readAt);

  const [challenge, team, contributions, cronache, roleRequests] = await Promise.all([
    getPendingChallengeReviews(),
    getPendingTeamReviews(),
    getPendingTeamContributionReviews(),
    (async () => {
      const supabase = await createClient();
      let query = supabase.from("cronache").select("generated_at").eq("status", "draft");
      if (readAt) query = query.gt("generated_at", readAt);
      return query;
    })(),
    (async () => {
      const supabase = await createClient();
      let query = supabase
        .from("admin_role_requests")
        .select("created_at")
        .eq("status", "pending");
      if (readAt) query = query.gt("created_at", readAt);
      return query;
    })(),
  ]);

  if (cronache.error) {
    console.error("[notifications] cronache draft count failed", cronache.error.message);
  }
  if (roleRequests.error) {
    console.error("[notifications] role request count failed", roleRequests.error.message);
  }

  return (
    challenge.filter((review) => afterRead(review.submittedAt)).length +
    team.filter((review) => afterRead(review.submittedAt)).length +
    contributions.filter((review) => afterRead(review.createdAt)).length +
    (cronache.error ? 0 : cronache.data?.length ?? 0) +
    (roleRequests.error ? 0 : roleRequests.data?.length ?? 0)
  );
}

export const getAdminNotificationCount = cache(async (): Promise<number> => {
  try {
    return await countUnseenAdminReviews();
  } catch (cause) {
    console.error("[notifications] admin review count failed", {
      message: cause instanceof Error ? cause.message : "unknown",
    });
    return 0;
  }
});

/** Counts for the navigation badges. Admin counts are only loaded for admins. */
export const getNavNotificationCounts = cache(
  async (includeAdmin = false): Promise<NavNotificationCounts> => {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return { games: 0, events: 0, admin: 0 };

      const readAt = await getEventsReadAt();
      const [invites, events] = await Promise.all([
        supabase
          .from("game_invitations")
          .select("game_id")
          .eq("user_id", user.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString()),
        readAt
          ? supabase
              .from("events")
              .select("id")
              .is("cancelled_at", null)
              .gt("created_at", readAt)
              .neq("organizer_id", user.id)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (invites.error) {
        console.error("[notifications] game invite count failed", {
          code: invites.error.code,
          message: invites.error.message,
        });
      }
      if (events.error) {
        console.error("[notifications] new event count failed", {
          code: events.error.code,
          message: events.error.message,
        });
      }

      return {
        games: invites.error ? 0 : (invites.data?.length ?? 0),
        events: events.error ? 0 : (events.data?.length ?? 0),
        admin: includeAdmin ? await getAdminNotificationCount() : 0,
      };
    } catch (cause) {
      console.error("[notifications] badge counts unavailable", {
        message: cause instanceof Error ? cause.message : "unknown",
      });
      return { games: 0, events: 0, admin: 0 };
    }
  },
);
