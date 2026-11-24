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
      <SpecialGames view={games} />
    </>
  );
}
