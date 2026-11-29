import { TEAM_LABELS, formatPoints } from "@/lib/scoring/format";
import type { TeamName } from "@/lib/supabase/database.types";

/** Shared head-to-head progress: approved contributions per team, not Birre. */
export function TeamProgress({
  birre,
  salsicce,
  unit,
  myTeam,
  note,
}: {
  birre: number;
  salsicce: number;
  unit?: string | null;
  myTeam?: TeamName | null;
  note?: string | null;
}) {
  const total = birre + salsicce;
  const birreShare = total > 0 ? (birre / total) * 100 : 50;
  const salsicceShare = 100 - birreShare;
  const amount = (value: number) => `${formatPoints(value)}${unit ? ` ${unit}` : ""}`;

  return (
    <div className="team-progress">
      <div className="team-progress-values">
        <span className="team-progress-side">
          <span className="team-name birre-text">
            <i className="team-dot birre-dot" />
            {TEAM_LABELS.birre}
            {myTeam === "birre" ? <b className="you-tag">TU</b> : null}
          </span>
          <strong>{amount(birre)}</strong>
        </span>
        <span className="versus">VS</span>
        <span className="team-progress-side">
          <span className="team-name salsicce-text">
            <i className="team-dot salsicce-dot" />
            {TEAM_LABELS.salsicce}
            {myTeam === "salsicce" ? <b className="you-tag">TU</b> : null}
          </span>
          <strong>{amount(salsicce)}</strong>
        </span>
      </div>
      <div
        className="team-progress-bar"
        role="img"
        aria-label={`Contributi approvati: ${TEAM_LABELS.birre} ${amount(birre)}, ${TEAM_LABELS.salsicce} ${amount(salsicce)}`}
      >
        <i className="team-progress-birre" style={{ width: `${birreShare}%` }} />
        <i className="team-progress-salsicce" style={{ width: `${salsicceShare}%` }} />
      </div>
      {note ? <p className="daily-footnote">{note}</p> : null}
    </div>
  );
}
