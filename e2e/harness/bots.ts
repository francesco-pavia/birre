import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import type { Database, MemberRole } from "../../src/lib/supabase/database.types";
import { anonKey, serviceClient, supabaseUrl, type Db } from "./env";

export type BotRole = Extract<MemberRole, "admin" | "member">;

export type Bot = {
  id: string;
  email: string;
  label: string;
  role: BotRole;
  client: Db;
  accessToken: string;
};

function tokenHash(properties: {
  hashed_token?: string;
  action_link?: string;
}): string {
  const fromLink = properties.action_link
    ? new URL(properties.action_link).searchParams.get("token_hash")
    : null;
  const hash = properties.hashed_token ?? fromLink;
  if (!hash) throw new Error("Magic link did not contain a token hash");
  return hash;
}

/**
 * Creates a real member in the local stack and obtains a usable session without
 * driving the browser. The UI confirmation flow is exercised separately by
 * signInBotPage; this keeps multi-bot setup fast.
 */
export async function createBot(
  db: Db,
  runId: string,
  index: number,
  label: string,
  role: BotRole,
): Promise<Bot> {
  const email = `qa-${runId}-${index}@example.com`;

  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.error || !created.data.user) {
    throw new Error(`Could not create bot ${label}: ${created.error?.message ?? "no user"}`);
  }
  const userId = created.data.user.id;

  const profile = await db.from("profiles").insert({ id: userId, display_name: label });
  if (profile.error) throw profile.error;

  const membership = await db
    .from("memberships")
    .insert({ user_id: userId, role, status: "active" });
  if (membership.error) throw membership.error;

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw new Error(`Could not generate bot link: ${link.error.message}`);

  const verifier = createClient(supabaseUrl(), anonKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const verified = await verifier.auth.verifyOtp({
    token_hash: tokenHash(link.data.properties),
    type: "magiclink",
  });
  if (verified.error || !verified.data.session) {
    throw new Error(`Could not verify bot session: ${verified.error?.message ?? "no session"}`);
  }

  const accessToken = verified.data.session.access_token;
  const client = createClient<Database>(supabaseUrl(), anonKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  return { id: userId, email, label, role, client, accessToken };
}

/** Signs a bot in through the app's own confirmation page, like a real member. */
export async function signInBotPage(page: Page, bot: Bot, db?: Db): Promise<void> {
  const admin = db ?? serviceClient();
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: bot.email });
  if (link.error) throw link.error;

  await page.goto(
    `/auth/confirm?token_hash=${encodeURIComponent(tokenHash(link.data.properties))}&type=magiclink&next=/`,
  );
  await page.getByRole("button", { name: "Entra in Birre Calde" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
}

export async function deleteBots(db: Db, bots: Bot[]): Promise<void> {
  const ids = bots.map((bot) => bot.id);
  if (ids.length === 0) return;

  // Auth user deletion does not always cascade to memberships when game rows
  // still reference the user, so end membership explicitly first. The schema
  // requires removed_at together with status='removed'.
  await db
    .from("memberships")
    .update({ status: "removed", removed_at: new Date().toISOString() })
    .in("user_id", ids);
  for (const bot of bots) {
    await db.auth.admin.deleteUser(bot.id);
  }
}
