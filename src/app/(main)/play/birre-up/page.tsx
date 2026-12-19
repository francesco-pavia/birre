import Link from "next/link";

import { BirreUpHome } from "@/components/birre-up/birre-up-home";
import { getBirreUpLeaderboard } from "@/lib/birre-up/data";

export default async function BirreUpPage() {
  const leaderboard = await getBirreUpLeaderboard();

  return (
    <>
      <Link className="back-link" href="/play/partite">
        ← Partite speciali
      </Link>
      <BirreUpHome leaderboard={leaderboard} />
    </>
  );
}
