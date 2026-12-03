import { AppShell } from "@/components/app-shell";
import { LiveRefresh } from "@/components/live-refresh";
import { RecapGate } from "@/components/recap/recap-gate";
import { RewardAnimationLayer } from "@/components/reward-animation-layer";
import { StreakRewardWatcher } from "@/components/streak-reward-watcher";
import { isAdminRole } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/identity";
import { syncCronacheDeliveryConfig } from "@/lib/cronache/actions";
import { getNavNotificationCounts } from "@/lib/notifications/in-app";
import { getAvatarUrl } from "@/lib/profile/data";
import { getPendingRecaps } from "@/lib/recap/data";
import { getMyLedger } from "@/lib/scoring/data";

export default async function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const identity = await requireMember();
  await syncCronacheDeliveryConfig();
  const [avatarUrl, counts, recaps, recentAwards] = await Promise.all([
    getAvatarUrl(identity.userId),
    getNavNotificationCounts(isAdminRole(identity.membership.role)),
    getPendingRecaps(identity.userId, identity.membership.joinedAt),
    getMyLedger(10),
  ]);

  const latestStreakBonus = recentAwards.find((award) => award.reason === "streak_bonus");

  return (
    <>
      <LiveRefresh />
      <RecapGate recaps={recaps} />
      <StreakRewardWatcher latestBonusId={latestStreakBonus?.id ?? null} />
      <RewardAnimationLayer recentAwards={recentAwards} />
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
