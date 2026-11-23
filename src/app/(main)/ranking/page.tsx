import Link from "next/link";

import { PageHeading, SectionHeading } from "@/components/ui";
import { avatarColor } from "@/lib/events/format";
import { getRankingOverview } from "@/lib/scoring/data";
import {
  TEAM_LABELS,
  formatMonthEyebrow,
  formatPoints,
  formatWeekRange,
} from "@/lib/scoring/format";
import type { TeamName } from "@/lib/supabase/database.types";

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

const TEAM_TEXT_CLASS: Record<TeamName, string> = {
  birre: "birre-text",
  salsicce: "salsicce-text",
};

const TEAM_DOT_CLASS: Record<TeamName, string> = {
  birre: "birre-dot",
  salsicce: "salsicce-dot",
};

const TEAM_CARD_CLASS: Record<TeamName, string> = {
  birre: "birre-team",
  salsicce: "salsicce-team",
};

export default async function RankingPage() {
  const { month, leaderboard, teamWeek } = await getRankingOverview();
  const weekRange = formatWeekRange(teamWeek.startsAt, teamWeek.endsAt);
  const teamOrder: TeamName[] = ["birre", "salsicce"];

  return (
    <>
      <PageHeading eyebrow={formatMonthEyebrow(month)} title="Classifica" />
      <div className="ranking-layout">
        <section className="panel ranking-panel">
          <SectionHeading eyebrow="INDIVIDUALE" title="Birre del mese" />
          <p className="muted">I pari merito condividono la posizione.</p>

          {leaderboard.length === 0 ? (
            <p className="muted">Nessun membro attivo da classificare.</p>
          ) : (
            <ol className="ranking-list">
              {leaderboard.map((row) => (
                <li key={row.userId}>
                  <span className="rank-number">{row.position}</span>
                  <span className={`avatar avatar-${avatarColor(row.displayName)}`}>
                    {initialOf(row.displayName)}
                  </span>
                  <span className="rank-name">
                    <Link href={`/profile/${row.userId}`}>{row.displayName}</Link>
                    {row.isViewer ? <small>Tu</small> : null}
                  </span>
                  <strong>
                    {formatPoints(row.score)}
                    <small> Birre</small>
                  </strong>
                </li>
              ))}
            </ol>
          )}

          <p className="muted score-note">
            Le Birre arrivano dalle attività del giorno, dalle sfide di squadra e dalle
            partite speciali. La stagione riparte da zero il primo del mese.
          </p>
        </section>

        <section className="panel weekly-panel">
          <SectionHeading eyebrow={`SETTIMANA · ${weekRange.toUpperCase()}`} title="Squadre" />
          <p className="muted">
            {weekRange} · le assegnazioni cambiano ogni lunedì.
            {teamWeek.status === "finalized" ? " Settimana chiusa." : ""}
          </p>

          {teamOrder.map((team) => {
            const members = teamWeek.teams[team];

            return (
              <div className={`weekly-team ${TEAM_CARD_CLASS[team]}`} key={team}>
                <div>
                  <span className={`team-name ${TEAM_TEXT_CLASS[team]}`}>
                    <i className={`team-dot ${TEAM_DOT_CLASS[team]}`} />
                    {TEAM_LABELS[team]}
                  </span>
                  <strong>
                    {formatPoints(teamWeek.scores[team])} <small>punti</small>
                  </strong>
                </div>
                <p>
                  <span>Membri</span>
                  <span>
                    {members.length === 0
                      ? "Nessun membro assegnato"
                      : members
                          .map((member) =>
                            member.isViewer
                              ? `${member.displayName} (tu)`
                              : member.displayName,
                          )
                          .join(" · ")}
                  </span>
                </p>
              </div>
            );
          })}

          <p className="muted score-note">
            Le sfide assegnano punti alla squadra; a fine settimana il totale di ogni
            squadra viene accreditato a tutti i suoi membri.
          </p>
        </section>
      </div>
    </>
  );
}
