import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import type { CronacheEntry } from "./types";

function mapRow(row: {
  week_start: string;
  status: CronacheEntry["status"];
  generator: CronacheEntry["generator"];
  content: string;
  model: string | null;
  prompt_version: string;
  generated_at: string;
  published_at: string | null;
}): CronacheEntry {
  return {
    weekStart: row.week_start,
    status: row.status,
    generator: row.generator,
    content: row.content,
    model: row.model,
    promptVersion: row.prompt_version,
    generatedAt: row.generated_at,
    publishedAt: row.published_at,
  };
}

/** Published journals visible to every active group member, newest first. */
export const getCronacheArchive = cache(async (): Promise<CronacheEntry[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cronache")
    .select(
      "week_start, status, generator, content, model, prompt_version, generated_at, published_at",
    )
    .eq("status", "published")
    .order("week_start", { ascending: false })
    .limit(60);

  if (error) throw new Error(error.message);
  return data.map(mapRow);
});

/** Drafts and published journals for the Gestione panel (admin RLS). */
export const getAdminCronache = cache(async (): Promise<CronacheEntry[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cronache")
    .select(
      "week_start, status, generator, content, model, prompt_version, generated_at, published_at",
    )
    .order("week_start", { ascending: false })
    .limit(60);

  if (error) throw new Error(error.message);
  return data.map(mapRow);
});
