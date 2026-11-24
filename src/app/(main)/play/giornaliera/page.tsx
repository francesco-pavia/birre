import Link from "next/link";

import { DailyChallenge, ChallengeProposal } from "@/components/daily-challenge";
import { DailyPhoto, PhotoProposal } from "@/components/daily-photo";
import { DailyPoll, PollProposal } from "@/components/daily-poll";
import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";

export default async function AttivitaDelGiornoPage() {
  const daily = await getDailyActivity();

  return (
    <>
      <PageHeading eyebrow={`GIOCA · ${formatToday()}`} title="Attività del giorno" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <section className="play-section">
        {daily ? (
          daily.kind === "photo" ? (
            <DailyPhoto activity={daily} />
          ) : daily.kind === "custom" ? (
            <DailyChallenge activity={daily} />
          ) : (
            <DailyPoll activity={daily} />
          )
        ) : (
          <div className="empty-pool">
            <span>✦</span>
            <p>Nessuna attività nel pool per oggi. Proponine una qui sotto.</p>
          </div>
        )}

        <h2 className="subheading-spaced">Proponi un’attività</h2>
        <div className="proposal-stack">
          <PollProposal />
          <PhotoProposal />
          <ChallengeProposal />
        </div>
      </section>
    </>
  );
}
