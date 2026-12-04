import { PageHeading } from "@/components/ui";
import { getPendingAdminRoleRequests } from "@/lib/admin/role-requests";
import { requireAdmin } from "@/lib/auth/identity";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { isAiConfigured } from "@/lib/cronache/ai";
import { getAdminCronache } from "@/lib/cronache/data";
import { getPendingChallengeReviews } from "@/lib/daily/review";
import { getStartedGames } from "@/lib/games/data";
import { getAdminPoolEntries } from "@/lib/pool/data";
import { getPendingTeamContributionReviews, getPendingTeamReviews } from "@/lib/team/review";
import { createClient } from "@/lib/supabase/server";

import { AdminCollapsible } from "@/components/admin-collapsible";
import { AdminReviewsReadMarker } from "@/components/admin-reviews-read-marker";
import { MemberAvatar } from "@/components/member-avatar";
import { AdminPoolPanel } from "@/components/pool-manager";
import { AdminGameVoidList } from "@/components/special-games";
import { AdminBirreAdjustment } from "./admin-birre-adjustment";
import { CronacheManager } from "./cronache-manager";
import { ChallengeReviewQueue } from "./challenge-review";
import { TeamContributionReviewQueue, TeamReviewQueue } from "./team-review";
import { InvitationManager, type InvitationRow } from "./invitation-manager";
import { MemberControls } from "./member-controls";
import { RoleRequestManager } from "./role-request-manager";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default async function AdminPage() {
  const identity = await requireAdmin();
  const supabase = await createClient();

  const [membershipResult, invitationResult, challengeReviews, teamReviews, contributionReviews, startedGames, poolEntries, roleRequests] =
    await Promise.all([
      supabase
        .from("memberships")
        .select("user_id, role, status, joined_at")
        .order("joined_at", { ascending: true }),
      supabase
        .from("invitations")
        .select("id, kind, email, created_at, redeemed_at, revoked_at")
        .order("created_at", { ascending: false })
        .limit(50),
      getPendingChallengeReviews(),
      getPendingTeamReviews(),
      getPendingTeamContributionReviews(),
      getStartedGames(),
      getAdminPoolEntries(),
      getPendingAdminRoleRequests(),
    ]);

  if (membershipResult.error) throw new Error(membershipResult.error.message);
  if (invitationResult.error) throw new Error(invitationResult.error.message);

  const memberships = membershipResult.data;
  const memberIds = memberships.map((membership) => membership.user_id);

  const profileResult =
    memberIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", memberIds)
      : { data: [], error: null };

  if (profileResult.error) throw new Error(profileResult.error.message);

  const [cronache] = await Promise.all([getAdminCronache()]);

  const profiles = new Map(
    profileResult.data.map((profile) => [profile.id, profile.display_name]),
  );

  const invitations: InvitationRow[] = invitationResult.data.map((invitation) => ({
    id: invitation.id,
    kind: invitation.kind,
    email: invitation.email,
    createdAt: invitation.created_at,
    redeemedAt: invitation.redeemed_at,
    revokedAt: invitation.revoked_at,
  }));

  const orderedMemberships = [...memberships].sort((a, b) => {
    if (a.status === b.status) return 0;
    return a.status === "active" ? -1 : 1;
  });

  const activeCount = memberships.filter((membership) => membership.status === "active").length;
  const viewerIsCreator = identity.membership.role === "creator";
  const adjustableMembers = memberships
    .filter((membership) => membership.status === "active")
    .map((membership) => ({
      userId: membership.user_id,
      displayName: profiles.get(membership.user_id) ?? "Membro",
      isSelf: membership.user_id === identity.userId,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "it"));

  return (
    <>
      <AdminReviewsReadMarker />
      <PageHeading
        eyebrow="AMMINISTRAZIONE"
        title="Gestione"
        action={<span className="season-chip">Solo Mastro Birraio e Salsicciari Maggiori</span>}
      />

      <div className="admin-layout">
        <AdminCollapsible eyebrow="GRUPPO" title="Membri" count={activeCount}>
          <p className="panel-subtitle">
            {activeCount} membri attivi. Il Mastro Birraio può nominare o revocare i
            Salsicciari Maggiori.
          </p>

          <ul className="admin-member-list">
            {orderedMemberships.map((membership) => {
              const displayName = profiles.get(membership.user_id) ?? "Membro";
              const isSelf = membership.user_id === identity.userId;
              const isActive = membership.status === "active";
              const canSetRole =
                viewerIsCreator &&
                isActive &&
                !isSelf &&
                membership.role !== "creator";
              const canRemove =
                isActive &&
                !isSelf &&
                membership.role !== "creator" &&
                (viewerIsCreator || membership.role === "member");

              return (
                <li key={membership.user_id}>
                <MemberAvatar
                  userId={membership.user_id}
                  displayName={displayName}
                  className="avatar avatar-gold"
                />
                  <div className="admin-member-copy">
                    <strong>
                      {displayName}
                      {isSelf ? " (tu)" : ""}
                    </strong>
                    <small>
                      {ROLE_LABELS[membership.role]} · dal {formatDate(membership.joined_at)}
                    </small>
                  </div>
                  {isActive ? (
                    <MemberControls
                      userId={membership.user_id}
                      role={membership.role}
                      displayName={displayName}
                      canSetRole={canSetRole}
                      canRemove={canRemove}
                    />
                  ) : (
                    <span className="admin-status">Rimosso</span>
                  )}
                </li>
              );
            })}
          </ul>
        </AdminCollapsible>

        <AdminCollapsible eyebrow="RUOLI" title="Richieste di promozione" count={roleRequests.length}>
          <RoleRequestManager requests={roleRequests} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="BIRRE" title="Modifica saldo">
          <AdminBirreAdjustment members={adjustableMembers} />
        </AdminCollapsible>

        <AdminCollapsible
          eyebrow="CRONACHE"
          title="Cronache di Birre"
          count={cronache.filter((entry) => entry.status === "draft").length}
        >
          <CronacheManager entries={cronache} aiConfigured={isAiConfigured()} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="INVITI" title="Invita nel gruppo" count={invitations.length}>
          <InvitationManager invitations={invitations} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="SFIDE" title="Completamenti da revisionare" count={challengeReviews.length}>
          <ChallengeReviewQueue reviews={challengeReviews} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="SQUADRE" title="Risultati da revisionare" count={teamReviews.length}>
          <TeamReviewQueue reviews={teamReviews} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="SQUADRE" title="Contributi da revisionare" count={contributionReviews.length}>
          <TeamContributionReviewQueue reviews={contributionReviews} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="POOL" title="Proposte nel pool" count={poolEntries.length}>
          <AdminPoolPanel entries={poolEntries} />
        </AdminCollapsible>

        <AdminCollapsible eyebrow="PARTITE" title="Partite avviate" count={startedGames.length}>
          <AdminGameVoidList games={startedGames} />
        </AdminCollapsible>
      </div>
    </>
  );
}
