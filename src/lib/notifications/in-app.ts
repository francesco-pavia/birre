import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type NavNotificationCounts = { games: number; events: number };

export const getEventsReadAt = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("section_reads")
    .select("read_at")
    .eq("user_id", user.id)
    .eq("section", "events")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data?.read_at ?? null;
});

/** Counts for the navigation badges: pending game invites and new events. */
export const getNavNotificationCounts = cache(async (): Promise<NavNotificationCounts> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { games: 0, events: 0 };

  const readAt = await getEventsReadAt();
  const [invites, events] = await Promise.all([
    supabase
      .from("game_invitations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString()),
    readAt
      ? supabase
          .from("events")
          .select("id", { count: "exact", head: true })
          .is("cancelled_at", null)
          .gt("created_at", readAt)
          .neq("organizer_id", user.id)
      : Promise.resolve({ count: 0, error: null }),
  ]);

  if (invites.error) throw new Error(invites.error.message);
  if (events.error) throw new Error(events.error.message);

  return { games: invites.count ?? 0, events: events.count ?? 0 };
});
