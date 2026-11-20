import type { MemberRole } from "@/lib/supabase/database.types";

export const ROLE_LABELS: Record<MemberRole, string> = {
  creator: "Mastro Birraio",
  admin: "Salsicciaro Maggiore",
  member: "Bevitore Semplice",
};

export function isAdminRole(role: MemberRole): boolean {
  return role === "creator" || role === "admin";
}
