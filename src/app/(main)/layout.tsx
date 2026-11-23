import { AppShell } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { requireMember } from "@/lib/auth/identity";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();

  return (
    <>
      <LiveRefresh />
      <AppShell
        member={{
          displayName: identity.profile?.displayName ?? "Membro",
          role: identity.membership.role,
        }}
      >
        {children}
      </AppShell>
    </>
  );
}
