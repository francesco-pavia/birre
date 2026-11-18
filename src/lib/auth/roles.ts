import type { MemberRole } from "@/lib/supabase/database.types";

export const ROLE_LABELS: Record<MemberRole, string> = {
  creator: "Creator",
  admin: "Admin",
  member: "Membro",
};

export function isAdminRole(role: MemberRole): boolean {
  return role === "creator" || role === "admin";
}
