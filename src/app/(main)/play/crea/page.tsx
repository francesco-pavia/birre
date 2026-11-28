import Link from "next/link";

import { ChallengeProposal } from "@/components/daily-challenge";
import { MemeTemplateProposal } from "@/components/daily-meme";
import { PhotoProposal } from "@/components/daily-photo";
import { PollProposal } from "@/components/daily-poll";
import { FormatMotif } from "@/components/format-motif";
import { TeamProposal } from "@/components/team-challenges";
import { PageHeading } from "@/components/ui";

export default function CreaUnGiocoPage() {
  return (
    <>
      <PageHeading eyebrow="GIOCA · NUOVE PROPOSTE" title="Crea un gioco" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <section className="play-section crea-section">
        <p className="muted crea-intro">
          Le tue proposte entrano nel pool: ogni giorno viene sorteggiata un’attività
          e ogni settimana due sfide di squadra.
        </p>
        <details className="crea-section-block">
          <summary>
            <FormatMotif kind="stack" variant="game" />
            <span className="crea-block-label">
              <strong>Proponi un’attività giornaliera</strong>
              <small>Scegli tra sondaggio, foto, sfida e template per i meme.</small>
            </span>
          </summary>
          <div className="crea-proposal-grid">
            <PollProposal />
            <PhotoProposal />
            <ChallengeProposal />
            <MemeTemplateProposal />
          </div>
        </details>
        <details className="crea-section-block">
          <summary>
            <FormatMotif kind="flag" variant="game" />
            <span className="crea-block-label">
              <strong>Proponi una sfida di squadra</strong>
              <small>Una sfida interna o testa a testa per la settimana.</small>
            </span>
          </summary>
          <div className="crea-team-form">
            <TeamProposal />
          </div>
        </details>
      </section>
    </>
  );
}
