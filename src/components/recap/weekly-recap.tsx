import { formatBirre, TEAM_LABELS } from "@/lib/scoring/format";
import type { TeamName } from "@/lib/supabase/database.types";
import type { WeeklyRecapData } from "@/lib/recap/types";

const TEAM_CARD_CLASS: Record<TeamName, string> = {
  birre: "birre-team",
  salsicce: "salsicce-team",
};

const TEAM_TEXT_CLASS: Record<TeamName, string> = {
  birre: "birre-text",
  salsicce: "salsicce-text",
};

const TEAM_ORDER: TeamName[] = ["birre", "salsicce"];

export function WeeklyRecap({ data }: { data: WeeklyRecapData }) {
  const tie = data.winners.length > 1;
  const winnerNames = data.winners.map((team) => TEAM_LABELS[team]).join(" e ");
  const heroTeam = data.winners[0];

  return (
    <div className="recap-content">
      <section className={`recap-hero ${TEAM_CARD_CLASS[heroTeam]}`}>
        <span className="recap-trophy" aria-hidden="true">
          🏆
        </span>
        <p className="recap-hero-kicker">
          {tie ? "Squadre vincitrici" : "Squadra vincitrice"}
        </p>
        <h2 className={`recap-hero-team ${TEAM_TEXT_CLASS[heroTeam]}`}>{winnerNames}</h2>
        <p className="recap-hero-copy">
          {tie
            ? `Pareggio! ${winnerNames} chiudono alla pari la settimana ${data.weekRange}: nessuna penalità, solo Birre per tutti.`
            : `Complimenti a ${winnerNames}! Hanno chiuso la settimana ${data.weekRange} in cima alla classifica.`}
        </p>
        <p className="recap-hero-period">{data.weekRange}</p>
      </section>

      <section className="recap-section">
        <h2 className="recap-section-title">Le nuove squadre</h2>
        <p className="muted">Nuove assegnazioni per la settimana che inizia.</p>
        <div className="recap-team-grid">
          {TEAM_ORDER.map((team) => {
            const won = data.winners.includes(team);
            return (
              <article
                className={`recap-team ${TEAM_CARD_CLASS[team]}${won ? " is-winner" : ""}`}
                key={team}
              >
                <div className="recap-team-head">
                  <span className={`team-name ${TEAM_TEXT_CLASS[team]}`}>
                    <i className={`team-dot ${team === "birre" ? "birre-dot" : "salsicce-dot"}`} />
                    {TEAM_LABELS[team]}
                  </span>
                  <strong className="recap-team-score">
                    {formatBirre(data.scores[team])} 🍺
                  </strong>
                </div>
                {won ? (
                  <p className="recap-winner-flag">🏆 Vincitrice della settimana scorsa</p>
                ) : null}
                <ul className="recap-member-list">
                  {data.teams[team].map((member) => (
                    <li key={member.userId}>
                      {member.displayName}
                      {member.isViewer ? <span className="recap-you"> · tu</span> : null}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
