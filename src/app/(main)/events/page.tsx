import Link from "next/link";

import { EventsReadMarker } from "@/components/events-read-marker";
import { EventList, type EventView } from "@/components/events/event-list";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getEventOverview } from "@/lib/events/data";
import { getEventsReadAt } from "@/lib/notifications/in-app";

type SearchParams = { view?: string | string[] };

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const identity = await requireMember();
  const { view } = await searchParams;
  const selected: EventView = view === "past" ? "past" : "upcoming";

  const [{ upcoming, past }, readAt] = await Promise.all([
    getEventOverview(identity.userId),
    getEventsReadAt(),
  ]);
  const events = selected === "past" ? past.slice(0, 5) : upcoming;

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
      <EventsReadMarker />
      <EventList events={events} view={selected} readAt={readAt} />
    </>
  );
}
