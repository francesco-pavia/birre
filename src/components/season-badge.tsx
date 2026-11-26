import { getSeasonMotif } from "@/components/season-emblem";
import {
  formatBirre,
  formatMonthLabel,
  formatRank,
} from "@/lib/scoring/format";

export type SeasonBadgeData = {
  seasonMonth: string;
  position: number;
  score: number;
};

type Tier = { label: string; className: string };

const GOLD: Tier = { label: "Boccale d'oro", className: "gold" };
const SILVER: Tier = { label: "Boccale d'argento", className: "silver" };
const BRONZE: Tier = { label: "Boccale di bronzo", className: "bronze" };
const WOOD: Tier = { label: "Boccale di legno", className: "wood" };

/** Tiers are presentation only; the stored badge keeps just position and score. */
function tierFor(position: number): Tier {
  if (position === 1) return GOLD;
  if (position === 2) return SILVER;
  if (position === 3) return BRONZE;
  return WOOD;
}

/**
 * One collectible medallion per season result, shared by Profilo, the group
 * inspect view and the Season Finale.
 */
export function SeasonBadge({
  badge,
  size = "sm",
}: {
  badge: SeasonBadgeData;
  size?: "sm" | "lg";
}) {
  const tier = tierFor(badge.position);
  const month = formatMonthLabel(badge.seasonMonth);
  const label = `${formatRank(badge.position)} posto — ${month} · ${formatBirre(badge.score)} 🍺 · ${tier.label}`;

  return (
    <span
      className={`season-badge season-badge--${size} season-badge--${tier.className}`}
      role="img"
      aria-label={label}
    >
      <span className="season-badge__motif" aria-hidden="true">
        {getSeasonMotif(badge.seasonMonth)}
      </span>
      <span className="season-badge__body" aria-hidden="true">
        <strong className="season-badge__rank">{formatRank(badge.position)}</strong>
        <span className="season-badge__tier">{tier.label}</span>
        <small className="season-badge__month">{month}</small>
        {size === "lg" ? (
          <span className="season-badge__score">{formatBirre(badge.score)} 🍺</span>
        ) : null}
      </span>
    </span>
  );
}
