import { signOutAction } from "@/app/(auth)/actions";
import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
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
  formatPoints,
  formatRank,
  formatSignedPoints,
} from "@/lib/scoring/format";

export default async function ProfilePage() {
  const identity = await requireMember();
  const [scoring, ledger, badges] = await Promise.all([
    getScoringOverview(),
    getMyLedger(),
    getMySeasonBadges(),
  ]);

  const displayName = identity.profile?.displayName ?? identity.email ?? "Membro";
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? "?";

  return (
    <>
      <PageHeading eyebrow="IL TUO SPAZIO" title="Profilo" />
      <div className="profile-grid">
        <section className="profile-card">
          <div className="profile-top">
            <span className="profile-avatar">{initial}</span>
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
              <strong>{formatPoints(scoring.score)}</strong>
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
                <b>{formatSignedPoints(entry.amount)}</b>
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
