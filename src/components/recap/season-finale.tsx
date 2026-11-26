import { SeasonBadge } from "@/components/season-badge";
import { formatBirre } from "@/lib/scoring/format";
import type { SeasonRecapData } from "@/lib/recap/types";

export function SeasonFinale({ data }: { data: SeasonRecapData }) {
  const podium = data.ranking.filter((row) => row.position <= 3).slice(0, 3);

  return (
    <div className="recap-content recap-content--season">
      <section className="recap-hero recap-hero--season">
        <span className="recap-confetti" aria-hidden="true">
          ✦ 🍺 ✦ 🍻 ✦
        </span>
        <p className="recap-hero-kicker">Stagione conclusa</p>
        <h2 className="recap-hero-team">{data.monthLabel}</h2>
        <p className="recap-hero-copy">
          Che stagione! Complimenti a tutti: i boccali di {data.monthLabel} sono qui, e la
          prossima stagione parte da zero.
        </p>
      </section>

      <section className="recap-section">
        <h2 className="recap-section-title">I boccali del mese</h2>
        <div className="recap-podium">
          {podium.map((row) => (
            <div className="recap-podium-item" key={row.userId}>
              <SeasonBadge
                size="lg"
                badge={{
                  seasonMonth: data.periodKey,
                  position: row.position,
                  score: row.score,
                }}
              />
              <span className="recap-podium-name">
                {row.displayName}
                {row.isViewer ? <span className="recap-you"> · tu</span> : null}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="recap-section">
        <h2 className="recap-section-title">Classifica finale</h2>
        <ol className="recap-ranking">
          {data.ranking.map((row) => (
            <li className={row.isViewer ? "is-viewer" : ""} key={row.userId}>
              <span className="recap-ranking-position">{row.position}°</span>
              <SeasonBadge
                badge={{
                  seasonMonth: data.periodKey,
                  position: row.position,
                  score: row.score,
                }}
              />
              <span className="recap-ranking-name">
                {row.displayName}
                {row.isViewer ? <span className="recap-you"> · tu</span> : null}
              </span>
              <strong>{formatBirre(row.score)} 🍺</strong>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
