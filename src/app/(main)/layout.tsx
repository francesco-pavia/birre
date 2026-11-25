import { AppShell } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { isAdminRole } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/identity";
import { getNavNotificationCounts } from "@/lib/notifications/in-app";
import { getAvatarUrl } from "@/lib/profile/data";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();
  const [avatarUrl, counts] = await Promise.all([
    getAvatarUrl(identity.userId),
    getNavNotificationCounts(isAdminRole(identity.membership.role)),
  ]);

  return (
    <>
      <LiveRefresh />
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
