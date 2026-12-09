import Link from "next/link";

import { BirropolyHome } from "@/components/birropoly/birropoly-home";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import {
  getBirropolyGames,
  getBirropolyLeaderboard,
  getBirropolyMembers,
} from "@/lib/birropoly/data";

export default async function BirropolyHomePage() {
  const [games, members, leaderboard] = await Promise.all([
    getBirropolyGames(),
    getBirropolyMembers(),
    getBirropolyLeaderboard(),
    requireMember(),
  ]);

  return (
    <>
      <PageHeading eyebrow="GIOCA · GIOCO SPECIALE" title="Birropoly" />
      <Link className="back-link" href="/play/partite">
        ← Torna alle Partite speciali
      </Link>
      <BirropolyHome games={games} members={members} leaderboard={leaderboard} />
    </>
  );
}
