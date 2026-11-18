import { AppShell } from "@/components/app-shell";
import { requireMember } from "@/lib/auth/identity";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();

  return (
    <AppShell
      member={{
        displayName: identity.profile?.displayName ?? identity.email ?? "Membro",
        role: identity.membership.role,
        email: identity.email,
      }}
    >
      {children}
    </AppShell>
  );
}
