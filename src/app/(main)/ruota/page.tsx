import Link from "next/link";

import { FortuneWheel } from "@/components/fortune-wheel";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { formatToday } from "@/lib/events/format";
import { getFortuneOverview, isFortuneCoolingDown } from "@/lib/fortune/data";

export default async function FortunePage() {
  await requireMember();
  const fortune = await getFortuneOverview();

  const title = fortune.teamLabel
    ? `Ti senti fortunata ${fortune.teamLabel}?`
    : "Ti senti fortunata?";

  return (
    <>
      <PageHeading eyebrow={`GIOCO GIORNALIERO · ${formatToday()}`} title={title} />
      <Link className="back-link" href="/">
        ← Torna alla Home
      </Link>
      <p className="fortune-intro">Un giro ogni 24 ore. Audentes (S)Fortuna iuvat!</p>
      <FortuneWheel
        balance={fortune.balance}
        lastSpin={fortune.lastSpin}
        initiallyAvailable={!isFortuneCoolingDown(fortune.lastSpin?.nextSpinAt ?? null)}
      />
    </>
  );
}
