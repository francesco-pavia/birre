import { PlayScreen } from "@/components/play-screen";
import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";
import { getTeamChallenges } from "@/lib/team/data";

export default async function PlayPage() {
  const [daily, teamChallenges] = await Promise.all([
    getDailyActivity(),
    getTeamChallenges(),
  ]);

  return (
    <>
      <PageHeading eyebrow={`OGGI · ${formatToday()}`} title="Gioca" />
      <PlayScreen daily={daily} teamChallenges={teamChallenges} />
    </>
  );
}
