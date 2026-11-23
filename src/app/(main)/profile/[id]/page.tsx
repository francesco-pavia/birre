import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeading, SectionHeading } from "@/components/ui";
import { formatMonthLabel, formatPoints, formatRank, formatSignedPoints } from "@/lib/scoring/format";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getMemberProfile } from "@/lib/profile/data";

export default async function InspectProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await getMemberProfile(id);
  if (!profile) notFound();

  const initial = Array.from(profile.displayName)[0]?.toUpperCase() ?? "?";

  return (
    <>
      <Link className="back-link" href="/ranking">
        ← Torna alla classifica
      </Link>
      <PageHeading eyebrow="PROFILO DEL GRUPPO" title={profile.displayName} />

      <div className="profile-grid">
        <section className="profile-card">
          <div className="profile-top">
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="profile-avatar profile-avatar-image"
                src={profile.avatarUrl}
                alt={`Foto di ${profile.displayName}`}
                width={66}
                height={66}
              />
            ) : (
              <span className="profile-avatar">{initial}</span>
            )}
            <div>
              <h2>{profile.nickname ?? profile.displayName}</h2>
              <p>{ROLE_LABELS[profile.role]}</p>
            </div>
          </div>
          <p className="profile-bio">{profile.bio || "Nessuna bio scritta."}</p>
          <div className="profile-stats">
            <div>
              <strong>{formatPoints(profile.score)}</strong>
              <span>Birre questo mese</span>
            </div>
            <div>
              <strong>{profile.position > 0 ? formatRank(profile.position) : "—"}</strong>
              <span>Posizione nel gruppo</span>
            </div>
            <div>
              <strong>{profile.team ?? "—"}</strong>
              <span>Squadra questa settimana</span>
            </div>
          </div>
        </section>

        <section className="panel">
          <SectionHeading eyebrow="GRUPPO" title="Partecipazione" />
          <dl className="settings-facts">
            <div>
              <dt>Attività giornaliere</dt>
              <dd>{profile.participation.daily}</dd>
            </div>
            <div>
              <dt>Contributi di squadra approvati</dt>
              <dd>{profile.participation.teamContributions}</dd>
            </div>
            <div>
              <dt>Partite speciali</dt>
              <dd>{profile.participation.games}</dd>
            </div>
          </dl>
          <p className="muted privacy-note">
            La cronologia delle Birre e l’email restano private.
          </p>
        </section>

        <section className="panel badge-panel">
          <SectionHeading eyebrow="STAGIONI" title="Distintivi" />
          {profile.badges.length === 0 ? (
            <p className="muted">Nessun distintivo ancora.</p>
          ) : (
            <div className="badge-list">
              {profile.badges.map((badge) => (
                <span className="season-badge" key={badge.seasonMonth}>
                  ✦{" "}
                  <span>
                    <strong>{formatRank(badge.position)} posto</strong>
                    <small>{formatMonthLabel(badge.seasonMonth)}</small>
                    <small>{formatSignedPoints(badge.score)} Birre</small>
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
