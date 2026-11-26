import { AppShell } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { RecapGate } from "@/components/recap/recap-gate";
import { isAdminRole } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/identity";
import { getNavNotificationCounts } from "@/lib/notifications/in-app";
import { getAvatarUrl } from "@/lib/profile/data";
import { getPendingRecaps } from "@/lib/recap/data";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();
  const [avatarUrl, counts, recaps] = await Promise.all([
    getAvatarUrl(identity.userId),
    getNavNotificationCounts(isAdminRole(identity.membership.role)),
    getPendingRecaps(identity.userId, identity.membership.joinedAt),
  ]);

  return (
    <>
      <LiveRefresh />
      <RecapGate recaps={recaps} />
      <AppShell
        member={{
          displayName: identity.profile?.displayName ?? "Membro",
          role: identity.membership.role,
          avatarUrl,
        }}
        counts={counts}
      >
        {children}
      </AppShell>
    </>
  );
}
