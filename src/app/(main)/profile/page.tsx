import { signOutAction } from "@/app/(auth)/actions";
import { ParticipationPanel } from "@/components/participation-panel";
import { RoleBadge } from "@/components/role-badge";
import { SeasonBadge } from "@/components/season-badge";
import { SettingsLink } from "@/components/settings-link";
import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getMemberProfile } from "@/lib/profile/data";
import {
  getMyLedger,
  getMySeasonBadges,
  getScoringOverview,
} from "@/lib/scoring/data";
import {
  POINT_REASON_LABELS,
  TEAM_LABELS,
  formatDays,
  formatLedgerDate,
  formatMonthLabel,
  formatBirre,
  formatRank,
  formatSignedBirre,
} from "@/lib/scoring/format";

export default async function ProfilePage() {
  const identity = await requireMember();
  const [scoring, ledger, badges, ownProfile] = await Promise.all([
    getScoringOverview(),
    getMyLedger(),
    getMySeasonBadges(),
    getMemberProfile(identity.userId),
  ]);

  const displayName = identity.profile?.displayName ?? identity.email ?? "Membro";
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? "?";

  return (
    <>
      <PageHeading title="Profilo" />
      <div className="profile-grid">
        <section className="profile-card">
          <div className="profile-card-head">
            <span className="eyebrow">IL MIO PROFILO</span>
            <SettingsLink className="profile-settings-link">
              <svg
                aria-hidden="true"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" />
              </svg>
              Impostazioni
            </SettingsLink>
          </div>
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
              <RoleBadge role={identity.membership.role} />
              {identity.email ? <p>{identity.email}</p> : null}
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
            {ownProfile ? (
              <div>
                <strong>
                  {formatDays(ownProfile.participation.streak.current)} /{" "}
                  {formatDays(ownProfile.participation.streak.best)}
                </strong>
                <span>Serie attuale / record</span>
              </div>
            ) : null}
          </div>
          <form action={signOutAction}>
            <button className="button button-outline" type="submit">
              Esci
            </button>
          </form>
        </section>

        <section className="panel ledger-panel">
          <SectionHeading eyebrow="RECENTI" title="Movimenti Birre" />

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

        </section>

        {ownProfile ? <ParticipationPanel participation={ownProfile.participation} /> : null}

        <section className="panel badge-panel">
          <SectionHeading eyebrow="STAGIONI" title="I tuoi distintivi" />

          {badges.length === 0 ? (
            <p className="muted">
              Nessun distintivo ancora. A fine mese ricevi il badge con la tua posizione.
            </p>
          ) : (
            <div className="badge-list">
              {badges.map((badge) => (
                <SeasonBadge badge={badge} key={badge.seasonMonth} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
