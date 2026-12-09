import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { parseList, parseState } from "./parse";
import type { BirropolyLeaderEntry, BirropolyListItem, BirropolyState } from "./types";

async function loadGames(): Promise<BirropolyListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birropoly_list_my_games");
  if (error) throw new Error(error.message);
  return parseList(data);
}

async function loadState(gameId: string): Promise<BirropolyState | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birropoly_get_state", { p_game_id: gameId });
  if (error) throw new Error(error.message);
  return parseState(data);
}

async function loadLeaderboard(): Promise<BirropolyLeaderEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birropoly_leaderboard");
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.userId !== "string") return [];
    return [
      {
        userId: row.userId,
        displayName: typeof row.displayName === "string" ? row.displayName : "Membro",
        birre: typeof row.birre === "number" ? row.birre : 0,
        matches: typeof row.matches === "number" ? row.matches : 0,
      },
    ];
  });
}

async function loadMembers(): Promise<{ id: string; displayName: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .order("display_name", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map((profile) => ({ id: profile.id, displayName: profile.display_name }));
}

export const getBirropolyMembers = cache(loadMembers);
export const getBirropolyGames = cache(loadGames);
export const getBirropolyState = cache(loadState);
export const getBirropolyLeaderboard = cache(loadLeaderboard);
