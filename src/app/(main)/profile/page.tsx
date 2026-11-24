import { signOutAction } from "@/app/(auth)/actions";
import { ProfileEditor, SettingsPanel } from "@/components/profile-editor";
import { ProfileSettings } from "@/components/profile-settings";
import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getMyNotificationPreferences } from "@/lib/notifications/data";
import { getMemberProfile } from "@/lib/profile/data";
import { ROLE_LABELS } from "@/lib/auth/roles";
import {
  getMyLedger,
  getMySeasonBadges,
  getScoringOverview,
} from "@/lib/scoring/data";
import {
  POINT_REASON_LABELS,
  TEAM_LABELS,
  formatLedgerDate,
  formatMonthLabel,
  formatBirre,
  formatRank,
  formatSignedBirre,
} from "@/lib/scoring/format";

export default async function ProfilePage() {
  const identity = await requireMember();
  const [scoring, ledger, badges, ownProfile, notificationPreferences] = await Promise.all([
    getScoringOverview(),
    getMyLedger(),
    getMySeasonBadges(),
    getMemberProfile(identity.userId),
    getMyNotificationPreferences(),
  ]);

  const displayName = identity.profile?.displayName ?? identity.email ?? "Membro";
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? "?";

  return (
    <>
      <PageHeading eyebrow="IL TUO SPAZIO" title="Profilo" />
      <div className="profile-grid">
        <section className="profile-card">
          <div className="profile-top">
            {ownProfile?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="profile-avatar profile-avatar-image"
                src={ownProfile.avatarUrl}
                alt="La tua foto del profilo"
                width={66}
                height={66}
              />
            ) : (
              <span className="profile-avatar">{initial}</span>
            )}
            <div>
              <h2>{displayName}</h2>
              <p>
                {ROLE_LABELS[identity.membership.role]}
                {identity.email ? ` · ${identity.email}` : ""}
              </p>
            </div>
          </div>
          <p className="profile-bio">
            {identity.profile?.bio || "Non hai ancora aggiunto una bio."}
          </p>
          <div className="profile-stats">
            <div>
              <strong>{formatBirre(scoring.score)}</strong>
              <span>Birre · {formatMonthLabel(scoring.month)}</span>
            </div>
            <div>
              <strong>{scoring.position > 0 ? formatRank(scoring.position) : "—"}</strong>
              <span>su {scoring.memberCount} membri</span>
            </div>
            <div>
              <strong>{scoring.team ? TEAM_LABELS[scoring.team] : "—"}</strong>
              <span>Squadra questa settimana</span>
            </div>
          </div>
          <form action={signOutAction}>
            <button className="button button-outline" type="submit">
              Esci
            </button>
          </form>
        </section>

        <ProfileSettings>
          <ProfileEditor
            displayName={ownProfile?.displayName ?? displayName}
            nickname={ownProfile?.nickname ?? null}
            bio={ownProfile?.bio ?? identity.profile?.bio ?? null}
            avatarUrl={ownProfile?.avatarUrl ?? null}
          />

          <SettingsPanel
            joinedAt={ownProfile?.joinedAt ?? identity.membership.joinedAt}
            vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
            preferences={notificationPreferences}
          />
        </ProfileSettings>

        <section className="panel ledger-panel">
          <SectionHeading eyebrow="PRIVATO · VISIBILE SOLO A TE" title="Movimenti Birre" />

          {ledger.length === 0 ? (
            <p className="muted">
              Nessun movimento ancora. Le Birre delle attività compariranno qui.
            </p>
          ) : (
            ledger.map((entry) => (
              <div className="ledger-row" key={entry.id}>
                <span className={`ledger-icon ${entry.amount > 0 ? "gold" : "coral"}`}>
                  {entry.amount > 0 ? "✓" : "−"}
                </span>
                <div>
                  <strong>{POINT_REASON_LABELS[entry.reason]}</strong>
                  <small>
                    {formatLedgerDate(entry.createdAt)}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </small>
                </div>
                <b>{formatSignedBirre(entry.amount)}</b>
              </div>
            ))
          )}

          <p className="muted privacy-note">La tua cronologia Birre resta privata.</p>
        </section>

        <section className="panel badge-panel">
          <SectionHeading eyebrow="STAGIONI" title="I tuoi distintivi" />

          {badges.length === 0 ? (
            <p className="muted">
              Nessun distintivo ancora. A fine mese ricevi il badge con la tua posizione.
            </p>
          ) : (
            <div className="badge-list">
              {badges.map((badge) => (
                <span className="season-badge" key={badge.seasonMonth}>
                  ✦{" "}
                  <span>
                    <strong>{formatRank(badge.position)} posto</strong>
                    <small>{formatMonthLabel(badge.seasonMonth)}</small>
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
