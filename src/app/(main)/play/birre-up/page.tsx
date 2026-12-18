import Link from "next/link";

import { BirreUpHome } from "@/components/birre-up/birre-up-home";
import { getBirreUpLeaderboard, getBirreUpStats } from "@/lib/birre-up/data";

export default async function BirreUpPage() {
  const [stats, leaderboard] = await Promise.all([
    getBirreUpStats(),
    getBirreUpLeaderboard(),
  ]);

  return (
    <>
      <Link className="back-link" href="/play/partite">
        ← Partite speciali
      </Link>
      <BirreUpHome stats={stats} leaderboard={leaderboard} />
    </>
  );
}
