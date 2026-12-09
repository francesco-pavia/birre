import Link from "next/link";

import { SpecialGames } from "@/components/special-games";
import { PageHeading } from "@/components/ui";
import { getGamesOverview } from "@/lib/games/data";

export default async function PartiteSpecialiPage() {
  const games = await getGamesOverview();

  return (
    <>
      <PageHeading eyebrow="GIOCA · QUANDO VUOI" title="Partite speciali" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <Link className="birro-feature-link" href="/play/birropoly">
        <span className="eyebrow">NUOVO GIOCO SPECIALE</span>
        <strong>BIRROPOLY</strong>
        <span>Compra. Costruisci. Riscuoti. Sopravvivi.</span>
        <span aria-hidden="true">Apri →</span>
      </Link>
      <SpecialGames view={games} />
    </>
  );
}
