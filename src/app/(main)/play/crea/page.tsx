import Link from "next/link";

import { ChallengeProposal } from "@/components/daily-challenge";
import { MemeTemplateProposal } from "@/components/daily-meme";
import { PhotoProposal } from "@/components/daily-photo";
import { PollProposal } from "@/components/daily-poll";
import { TeamProposal } from "@/components/team-challenges";
import { PageHeading } from "@/components/ui";

export default function CreaUnGiocoPage() {
  return (
    <>
      <PageHeading eyebrow="GIOCA · NUOVE PROPOSTE" title="Crea un gioco" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <section className="play-section">
        <details className="poll-proposal">
          <summary>Proponi un’attività giornaliera</summary>
          <div className="proposal-stack">
            <PollProposal />
            <PhotoProposal />
            <ChallengeProposal />
            <MemeTemplateProposal />
          </div>
        </details>
        <details className="poll-proposal">
          <summary>Proponi una sfida di squadra</summary>
          <TeamProposal />
        </details>
      </section>
    </>
  );
}
