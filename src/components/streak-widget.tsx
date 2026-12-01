import { formatDays } from "@/lib/scoring/format";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TARGET = 5;

/** Compact Home widget: progress towards the next 50 Birre streak reward. */
export function StreakWidget({ current }: { current: number }) {
  const progress = current > 0 && current % TARGET === 0 ? TARGET : current % TARGET;
  const remaining = TARGET - progress;
  const note =
    progress === TARGET
      ? "Premio ottenuto! Prossimo tra 5 giorni"
      : remaining === 1
        ? "Manca 1 giorno a +50 🍺"
        : `Mancano ${remaining} giorni a +50 🍺`;
  const dash = (CIRCUMFERENCE * progress) / TARGET;

  return (
    <section className="panel streak-widget" aria-label="La tua serie">
      <span className="eyebrow">LA TUA SERIE</span>
      <div
        className="streak-ring"
        role="img"
        aria-label={`Serie attuale: ${formatDays(current)}. ${note}`}
      >
        <svg className="streak-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="streak-ring-track" cx="50" cy="50" r={RADIUS} />
          <circle
            className="streak-ring-fill"
            cx="50"
            cy="50"
            r={RADIUS}
            strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
          />
        </svg>
        <span className="streak-ring-value" aria-hidden="true">
          <strong>{progress}</strong>
          <span>/{TARGET}</span>
        </span>
      </div>
      <strong className="streak-widget-status">{formatDays(current)} di fila!</strong>
      <p className="streak-widget-note">{note}</p>
    </section>
  );
}
