import type { RecapData, RecapKind } from "@/lib/recap/types";

import { SeasonFinale } from "./season-finale";
import { WeeklyRecap } from "./weekly-recap";

/** Add a new recap screen here; the gate and shell stay unchanged. */
export const RECAP_COPY: Record<RecapKind, { eyebrow: string; title: string }> = {
  week: { eyebrow: "RIEPILOGO SETTIMANALE", title: "Una nuova settimana!" },
  season: { eyebrow: "FINALE DI STAGIONE", title: "Che stagione!" },
};

export function RecapContent({ recap }: { recap: RecapData }) {
  switch (recap.kind) {
    case "week":
      return <WeeklyRecap data={recap} />;
    case "season":
      return <SeasonFinale data={recap} />;
    default:
      return null;
  }
}
