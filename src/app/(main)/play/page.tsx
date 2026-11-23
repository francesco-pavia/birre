import { PlayScreen } from "@/components/play-screen";
import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";

export default async function PlayPage() {
  const daily = await getDailyActivity();

  return (
    <>
      <PageHeading eyebrow={`OGGI · ${formatToday()}`} title="Gioca" />
      <PlayScreen daily={daily} />
    </>
  );
}
