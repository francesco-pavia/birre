import Link from "next/link";

import { MemberAvatar } from "@/components/member-avatar";
import { SeasonEmblem } from "@/components/season-emblem";
import { PageHeading, SectionHeading } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getBirreUpLeaderboard } from "@/lib/birre-up/data";
import { getMemberDirectory } from "@/lib/profile/data";
import { getRankingOverview, type LeaderboardRow } from "@/lib/scoring/data";
import {
  TEAM_LABELS,
  formatMonthEyebrow,
  formatBirre,
  formatWeekRange,
} from "@/lib/scoring/format";
import type { MemberRole, TeamName } from "@/lib/supabase/database.types";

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

function RankRow({ row, role }: { row: LeaderboardRow; role?: MemberRole }) {
  return (
    <li>
      <span className="rank-number">{row.position}</span>
      <MemberAvatar userId={row.userId} displayName={row.displayName} />
      <span className="rank-name">
        <Link href={`/profile/${row.userId}`} data-sfx="click">
          {row.displayName}
        </Link>
        {role ? <small>{ROLE_LABELS[role]}{row.isViewer ? " · Tu" : ""}</small> : null}
      </span>
      <strong>{formatBirre(row.score)}</strong>
    </li>
  );
}

export default async function RankingPage() {
  const [{ month, leaderboard, allTimeLeaderboard, teamWeek }, directory, birreUp] =
    await Promise.all([
      getRankingOverview(),
      getMemberDirectory(),
      getBirreUpLeaderboard(),
    ]);
  const roles = new Map(directory.map((member) => [member.id, member.role] as const));
  const weekRange = formatWeekRange(teamWeek.startsAt, teamWeek.endsAt);
  const teamOrder: TeamName[] = ["birre", "salsicce"];

  return (
    <>
      <PageHeading
        eyebrow={formatMonthEyebrow(month)}
        title="Classifica"
        action={<SeasonEmblem />}
      />
      <div className="ranking-layout">
        <section className="panel ranking-panel">
          <SectionHeading eyebrow="STAGIONALE" title="Birre del mese" />

          {leaderboard.length === 0 ? (
            <p className="muted">Nessun membro attivo da classificare.</p>
          ) : (
            <ol className="ranking-list">
              {leaderboard.map((row) => (
                <RankRow row={row} role={roles.get(row.userId)} key={row.userId} />
              ))}
            </ol>
          )}

          <p className="muted score-note">
            Le Birre arrivano dalle attività del giorno, dalle sfide di squadra e dalle
            partite speciali. La stagione riparte da zero il primo del mese.
          </p>
        </section>

        <section className="panel weekly-panel">
          <SectionHeading eyebrow={`SETTIMANALE · ${weekRange.toUpperCase()}`} title="Squadre" />
          <p className="muted">
            Le assegnazioni cambiano ogni lunedì.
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
                  <strong>{formatBirre(teamWeek.scores[team])}</strong>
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
            Le sfide assegnano birre alla squadra; a fine settimana il totale di ogni
            squadra viene accreditato a tutti i suoi membri.
          </p>
        </section>

        <section className="panel all-time-panel">
          <SectionHeading eyebrow="ALL-TIME" title="Classifica assoluta" />
          <p className="muted">Tutte le Birre guadagnate finora, somma di ogni stagione.</p>

          {allTimeLeaderboard.length === 0 ? (
            <p className="muted">Nessun membro attivo da classificare.</p>
          ) : (
            <ol className="ranking-list">
              {allTimeLeaderboard.map((row) => (
                <RankRow row={row} role={roles.get(row.userId)} key={row.userId} />
              ))}
            </ol>
          )}
        </section>

        <section className="panel birre-up-panel">
          <SectionHeading eyebrow="GIOCO SPECIALE" title="Birre Up!" />
          <p className="muted">
            Quota massima raggiunta. Il premio in Birre rispetta i limiti giornalieri.
          </p>
          {birreUp.length === 0 ? (
            <p className="muted">Nessuna corsa registrata.</p>
          ) : (
            <ol className="ranking-list">
              {birreUp.map((row) => (
                <li key={row.userId}>
                  <span className="rank-number">{row.position}</span>
                  <MemberAvatar userId={row.userId} displayName={row.displayName} />
                  <span className="rank-name">
                    <Link href={`/profile/${row.userId}`} data-sfx="click">
                      {row.displayName}
                    </Link>
                    {row.isViewer ? <small>Tu</small> : null}
                  </span>
                  <strong>{row.bestAltitude} m</strong>
                </li>
              ))}
            </ol>
          )}
          <p className="score-note">
            <Link href="/play/birre-up" data-sfx="click">Apri Birre Up! →</Link>
          </p>
        </section>
      </div>
    </>
  );
}
