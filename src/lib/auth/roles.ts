import type { MemberRole } from "@/lib/supabase/database.types";

export const ROLE_LABELS: Record<MemberRole, string> = {
  creator: "Mastro Birraio",
  admin: "Salsicciaro Maggiore",
  member: "Bevitore Semplice",
};

/** Motti shown by the role badge on the profile card, keyed by stored role. */
export const ROLE_MOTTOS: Record<MemberRole, string> = {
  creator: "Trasformo l’acqua in birra calda.",
  admin: "Da grandi salsicce derivano grandi responsabilità.",
  member: "Bevo, quindi sono.",
};

export function isAdminRole(role: MemberRole): boolean {
  return role === "creator" || role === "admin";
}
