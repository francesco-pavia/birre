import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "../../src/lib/supabase/database.types";

export type Db = SupabaseClient<Database>;

/** E2E tests always run against the local Supabase stack, never production. */
export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must point at the local Supabase stack`);
  }
  return value;
}

export function supabaseUrl(): string {
  return requiredEnv("E2E_SUPABASE_URL");
}

export function anonKey(): string {
  return requiredEnv("E2E_SUPABASE_ANON_KEY");
}

export function serviceKey(): string {
  return requiredEnv("E2E_SUPABASE_SERVICE_KEY");
}

export function serviceClient(): Db {
  return createClient<Database>(supabaseUrl(), serviceKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

/**
 * Some timestamps are intentionally absent from the app's typed Update surface
 * because no user-facing mutation writes them. Time travel needs to, and only
 * ever runs against the local stack with the service key.
 */
export function rawServiceClient(): SupabaseClient {
  return createClient(supabaseUrl(), serviceKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

export function unwrap<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined) {
    throw new Error("Expected a value from the local database but got none");
  }
  return result.data as NonNullable<T>;
}
