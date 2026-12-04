import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type AdminRoleRequest = {
  userId: string;
  displayName: string;
  note: string | null;
  createdAt: string;
};

/** Pending promotion asks, readable only by Creator and Administrators (RLS). */
export const getPendingAdminRoleRequests = cache(async (): Promise<AdminRoleRequest[]> => {
  const supabase = await createClient();
  const { data: requests, error } = await supabase
    .from("admin_role_requests")
    .select("requester_id, note, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  if (!requests?.length) return [];

  const userIds = requests.map((request) => request.requester_id);
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds);

  if (profileError) throw new Error(profileError.message);

  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));

  return requests.map((request) => ({
    userId: request.requester_id,
    displayName: names.get(request.requester_id) ?? "Membro",
    note: request.note,
    createdAt: request.created_at,
  }));
});
