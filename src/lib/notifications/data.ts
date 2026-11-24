import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type NotificationPreferences = {
  games: boolean;
  events: boolean;
  season: boolean;
  week: boolean;
};

const NONE: NotificationPreferences = {
  games: false,
  events: false,
  season: false,
  week: false,
};

/** Private, owner-scoped preferences. A missing row means every category is off. */
export const getMyNotificationPreferences = cache(
  async (): Promise<NotificationPreferences> => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NONE;

    const { data, error } = await supabase
      .from("notification_preferences")
      .select("games, events, season, week")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !data) return NONE;
    return {
      games: data.games,
      events: data.events,
      season: data.season,
      week: data.week,
    };
  },
);
