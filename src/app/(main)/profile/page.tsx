import { signOutAction } from "@/app/(auth)/actions";
import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { ROLE_LABELS } from "@/lib/auth/roles";

export default async function ProfilePage() {
  const identity = await requireMember();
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
              <strong>860</strong>
              <span>Birre · novembre</span>
            </div>
            <div>
              <strong>3°</strong>
              <span>Classifica mensile</span>
            </div>
            <div>
              <strong>Birre</strong>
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
          <div className="ledger-row">
            <span className="ledger-icon gold">✓</span>
            <div>
              <strong>Voto al sondaggio</strong>
              <small>Oggi · 10:42</small>
            </div>
            <b>+25</b>
          </div>
          <div className="ledger-row">
            <span className="ledger-icon coral">✦</span>
            <div>
              <strong>Bonus risposta più votata</strong>
              <small>17 novembre · 21:10</small>
            </div>
            <b>+25</b>
          </div>
          <div className="ledger-row">
            <span className="ledger-icon blue">◈</span>
            <div>
              <strong>Foto del giorno</strong>
              <small>16 novembre · 09:03</small>
            </div>
            <b>+50</b>
          </div>
          <p className="muted privacy-note">La tua cronologia Birre resta privata.</p>
        </section>
        <section className="panel badge-panel">
          <SectionHeading eyebrow="STAGIONI" title="I tuoi distintivi" />
          <div className="season-badge">
            ✦{" "}
            <span>
              <strong>3° posto</strong>
              <small>Ottobre 2026</small>
            </span>
          </div>
        </section>
      </div>
    </>
  );
}
