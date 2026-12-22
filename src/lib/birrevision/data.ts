import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { parseCategories, parseLeaderboard, parseState } from "./parse";
import type {
  BirrevisionCategory,
  BirrevisionLeaderEntry,
  BirrevisionListItem,
  BirrevisionOpenLobby,
  BirrevisionState,
} from "./types";

async function loadCategories(): Promise<BirrevisionCategory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_categories");
  if (error) throw new Error(error.message);
  return parseCategories(data);
}

async function loadGames(): Promise<BirrevisionListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_list_my_games");
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string") return [];
    return [
      {
        id: row.id,
        code: typeof row.code === "string" ? row.code : "",
        title: typeof row.title === "string" ? row.title : "Birrevision",
        phase: typeof row.phase === "string" ? row.phase : "lobby",
        roundsTotal: typeof row.roundsTotal === "number" ? row.roundsTotal : 10,
        hostId: typeof row.hostId === "string" ? row.hostId : "",
        createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
      },
    ];
  });
}

async function loadState(gameId: string): Promise<BirrevisionState | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_get_state", { p_game_id: gameId });
  if (error) throw new Error(error.message);
  return parseState(data);
}

async function loadOpenLobbies(): Promise<BirrevisionOpenLobby[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_open_lobbies");
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string") return [];
    return [
      {
        id: row.id,
        title: typeof row.title === "string" ? row.title : "Birrevision",
        hostName: typeof row.hostName === "string" ? row.hostName : "Giocatore",
        players: typeof row.players === "number" ? row.players : 0,
        roundsTotal: typeof row.roundsTotal === "number" ? row.roundsTotal : 10,
        minPlayers: typeof row.minPlayers === "number" ? row.minPlayers : 1,
        categories: Array.isArray(row.categories)
          ? row.categories.filter((value): value is string => typeof value === "string")
          : [],
        createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
      },
    ];
  });
}

async function loadLeaderboard(): Promise<BirrevisionLeaderEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("birrevision_leaderboard");
  if (error) throw new Error(error.message);
  return parseLeaderboard(data);
}

export const getBirrevisionCategories = cache(loadCategories);
export const getBirrevisionGames = cache(loadGames);
export const getBirrevisionState = cache(loadState);
export const getBirrevisionOpenLobbies = cache(loadOpenLobbies);
export const getBirrevisionLeaderboard = cache(loadLeaderboard);
