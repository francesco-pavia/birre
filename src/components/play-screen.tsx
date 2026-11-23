"use client";

import { DailyChallenge, ChallengeProposal } from "@/components/daily-challenge";
import { DailyPhoto, PhotoProposal } from "@/components/daily-photo";
import { DailyPoll, PollProposal } from "@/components/daily-poll";
import { SectionHeading } from "@/components/ui";
import { SpecialGames } from "@/components/special-games";
import { MyPoolPanel } from "@/components/pool-manager";
import { TeamChallenges } from "@/components/team-challenges";
import type { DailyActivityView } from "@/lib/daily/data";
import type { GamesView } from "@/lib/games/data";
import type { PoolEntryView } from "@/lib/pool/data";
import type { TeamChallengesView } from "@/lib/team/data";

export function PlayScreen({
  daily,
  teamChallenges,
  games,
  poolEntries,
}: {
  daily: DailyActivityView | null;
  teamChallenges: TeamChallengesView | null;
  games: GamesView;
  poolEntries: PoolEntryView[];
}) {
  return (
    <>
      <div className="play-intro">
        <p>Una cosa al giorno, due sfide a settimana, una partita quando vuoi.</p>
      </div>

      <section className="play-section">
        <SectionHeading eyebrow="OGGI" title="Attività del giorno" />
        {daily ? (
          daily.kind === "photo" ? (
            <DailyPhoto activity={daily} />
          ) : daily.kind === "custom" ? (
            <DailyChallenge activity={daily} />
          ) : (
            <DailyPoll activity={daily} />
          )
        ) : (
          <div className="empty-pool">
            <span>✦</span>
            <p>
              Nessuna attività nel pool per oggi. Proponi una foto, un sondaggio o una
              sfida qui sotto: il sorteggio sceglie per tutto il gruppo.
            </p>
          </div>
        )}
        <div className="proposal-row proposal-row-three">
          <PhotoProposal />
          <PollProposal />
          <ChallengeProposal />
        </div>
      </section>

      <TeamChallenges view={teamChallenges} />

      <MyPoolPanel entries={poolEntries} />

      <SpecialGames view={games} />
    </>
  );
}
