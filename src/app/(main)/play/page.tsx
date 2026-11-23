import { PlayScreen } from "@/components/play-screen";
import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";
import { getGamesOverview } from "@/lib/games/data";
import { getMyPoolEntries } from "@/lib/pool/data";
import { getTeamChallenges } from "@/lib/team/data";

export default async function PlayPage() {
  const [daily, teamChallenges, games, poolEntries] = await Promise.all([
    getDailyActivity(),
    getTeamChallenges(),
    getGamesOverview(),
    getMyPoolEntries(),
  ]);

  return (
    <>
      <PageHeading eyebrow={`OGGI · ${formatToday()}`} title="Gioca" />
      <PlayScreen daily={daily} teamChallenges={teamChallenges} games={games} poolEntries={poolEntries} />
    </>
  );
}
