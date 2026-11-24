import Link from "next/link";

import { CreatePanel } from "@/components/special-games";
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
        <CreatePanel balance={games.balance} />
      </section>
    </>
  );
}
