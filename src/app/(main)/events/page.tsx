import Link from "next/link";

import { EventList, type EventView } from "@/components/events/event-list";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getEventOverview } from "@/lib/events/data";

type SearchParams = { view?: string | string[] };

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const identity = await requireMember();
  const { view } = await searchParams;
  const selected: EventView = view === "past" ? "past" : "upcoming";

  const { upcoming, past } = await getEventOverview(identity.userId);
  const events = selected === "past" ? past : upcoming;

  return (
    <>
      <PageHeading
        eyebrow="PIANI DEL GRUPPO"
        title="Eventi"
        action={
          <Link className="button button-dark" href="/events/new">
            ＋ Crea evento
          </Link>
        }
      />
      <EventList events={events} view={selected} />
    </>
  );
}
