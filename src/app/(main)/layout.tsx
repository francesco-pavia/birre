import { AppShell } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { requireMember } from "@/lib/auth/identity";
import { getAvatarUrl } from "@/lib/profile/data";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();
  const avatarUrl = await getAvatarUrl(identity.userId);

  return (
    <>
      <LiveRefresh />
      <AppShell
        member={{
          displayName: identity.profile?.displayName ?? "Membro",
          role: identity.membership.role,
          avatarUrl,
        }}
      >
        {children}
      </AppShell>
    </>
  );
}
