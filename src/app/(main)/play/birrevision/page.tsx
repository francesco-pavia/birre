import Link from "next/link";

import { BirrevisionHome } from "@/components/birrevision/birrevision-home";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import {
  getBirrevisionCategories,
  getBirrevisionGames,
  getBirrevisionLeaderboard,
  getBirrevisionOpenLobbies,
} from "@/lib/birrevision/data";

export default async function BirrevisionHomePage() {
  const [games, categories, leaderboard, openLobbies] = await Promise.all([
    getBirrevisionGames(),
    getBirrevisionCategories(),
    getBirrevisionLeaderboard(),
    getBirrevisionOpenLobbies(),
    requireMember(),
  ]);

  return (
    <>
      <PageHeading eyebrow="GIOCA · GIOCO MUSICALE" title="Birrevision" />
      <Link className="back-link" href="/play/partite">
        ← Torna alle Partite speciali
      </Link>
      <BirrevisionHome
        games={games}
        categories={categories}
        leaderboard={leaderboard}
        openLobbies={openLobbies}
      />
    </>
  );
}
