"use client";

import { createClient } from "@/lib/supabase/browser";

export type TeamPosition = {
  userId: string;
  x: number;
  y: number;
  z: number;
  altitude: number;
  salsicce: number;
  portal: boolean;
};

export type TeamRealtimeHandlers = {
  onPosition: (position: TeamPosition) => void;
  onPresence: (online: string[]) => void;
};

/** Broadcasts only local positions; physics and results stay local/server-owned. */
export function subscribeTeamRealtime(
  matchId: string,
  userId: string,
  handlers: TeamRealtimeHandlers,
): { send: (position: TeamPosition) => void; unsubscribe: () => void } {
  const supabase = createClient();
  const channel = supabase.channel(`birre-up-team:${matchId}`, {
    config: { presence: { key: userId } },
  });

  channel
    .on("broadcast", { event: "position" }, ({ payload }) => {
      const data = payload as Partial<TeamPosition>;
      if (
        typeof data.userId === "string" &&
        typeof data.x === "number" &&
        typeof data.y === "number" &&
        typeof data.z === "number"
      ) {
        handlers.onPosition(data as TeamPosition);
      }
    })
    .on("presence", { event: "sync" }, () => {
      const online = Object.keys(channel.presenceState()).filter((key) => key !== userId);
      handlers.onPresence(online);
    })
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({ user_id: userId, online_at: new Date().toISOString() });
      }
    });

  return {
    send: (position) => {
      void channel.send({ type: "broadcast", event: "position", payload: position });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
