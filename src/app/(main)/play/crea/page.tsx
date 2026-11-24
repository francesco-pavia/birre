import Link from "next/link";

import { CreatePanel } from "@/components/special-games";
import { TeamProposal } from "@/components/team-challenges";
import { PageHeading } from "@/components/ui";
import { getGamesOverview } from "@/lib/games/data";

export default async function CreaUnGiocoPage() {
  const games = await getGamesOverview();

  return (
    <>
      <PageHeading eyebrow="GIOCA · NUOVA PARTITA" title="Crea un gioco" />
      <Link className="back-link" href="/play/partite">
        ← Torna alle partite
      </Link>
      <section className="play-section">
        <CreatePanel
          balance={games.balance}
          members={games.members}
          viewerId={games.viewerId}
        />
      </section>
      <section className="play-section">
        <h2 className="subheading-spaced">Sfide di squadra</h2>
        <TeamProposal />
      </section>
    </>
  );
}
