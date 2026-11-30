import { formatDays } from "@/lib/scoring/format";

import { SectionHeading } from "@/components/ui";

export type ParticipationData = {
  daily: number;
  teamContributions: number;
  games: number;
  streak: { current: number; best: number };
};

/** Group-visible participation statistics, shared by the owner and inspect profiles. */
export function ParticipationPanel({ participation }: { participation: ParticipationData }) {
  return (
    <section className="panel">
      <SectionHeading eyebrow="GRUPPO" title="Partecipazione" />
      <dl className="settings-facts">
        <div>
          <dt>Attività giornaliere</dt>
          <dd>{participation.daily}</dd>
        </div>
        <div>
          <dt>Contributi di squadra approvati</dt>
          <dd>{participation.teamContributions}</dd>
        </div>
        <div>
          <dt>Partite speciali</dt>
          <dd>{participation.games}</dd>
        </div>
        <div>
          <dt>Serie attuale</dt>
          <dd>{formatDays(participation.streak.current)}</dd>
        </div>
        <div>
          <dt>Serie record</dt>
          <dd>{formatDays(participation.streak.best)}</dd>
        </div>
      </dl>
      <p className="muted privacy-note">
        La cronologia completa delle Birre e l’email restano private.
      </p>
    </section>
  );
}
