import Link from "next/link";

import { ProfileEditor, SettingsPanel } from "@/components/profile-editor";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getMyNotificationPreferences } from "@/lib/notifications/data";
import { getMemberProfile } from "@/lib/profile/data";

export default async function ImpostazioniPage() {
  const identity = await requireMember();
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;
  const [ownProfile, notificationPreferences] = await Promise.all([
    getMemberProfile(identity.userId),
    getMyNotificationPreferences(),
  ]);

  return (
    <>
      <PageHeading eyebrow="PROFILO · IMPOSTAZIONI" title="Impostazioni" />
      <Link className="back-link" href="/profile">
        ← Torna al profilo
      </Link>
      <div className="settings-page-grid">
        <ProfileEditor
          displayName={ownProfile?.displayName ?? identity.profile?.displayName ?? "Membro"}
          nickname={ownProfile?.nickname ?? null}
          bio={ownProfile?.bio ?? identity.profile?.bio ?? null}
          avatarUrl={ownProfile?.avatarUrl ?? null}
        />
        <SettingsPanel
          joinedAt={ownProfile?.joinedAt ?? identity.membership.joinedAt}
          preferences={notificationPreferences}
          vapidPublicKey={vapidPublicKey}
        />
      </div>
    </>
  );
}
