import Link from "next/link";

import { TeamChallenges } from "@/components/team-challenges";
import { PageHeading } from "@/components/ui";
import { getTeamChallenges } from "@/lib/team/data";

export default async function SfideDiSquadraPage() {
  const teamChallenges = await getTeamChallenges();

  return (
    <>
      <PageHeading eyebrow="GIOCA · SETTIMANA" title="Sfide di squadra" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <TeamChallenges view={teamChallenges} />
    </>
  );
}
