const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export type SupabasePublicConfig = {
  url: string;
  key: string;
};

export function hasSupabaseConfig(): boolean {
  return Boolean(publicUrl && publishableKey);
}

/**
 * Public Supabase configuration, safe to use in the browser.
 * Throws a readable error when the project has not been configured yet.
 */
export function getSupabaseConfig(): SupabasePublicConfig {
  if (!publicUrl || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  return { url: publicUrl, key: publishableKey };
}
