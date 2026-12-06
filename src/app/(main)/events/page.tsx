import Link from "next/link";

import { EventsReadMarker } from "@/components/events-read-marker";
import { EventCalendar } from "@/components/events/event-calendar";
import { EventList } from "@/components/events/event-list";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { buildMemberAccents } from "@/lib/events/accents";
import { resolveDay, resolveMonth, zurichDateKey } from "@/lib/events/calendar";
import { getEventOverview } from "@/lib/events/data";
import { eventPhase } from "@/lib/events/format";
import { getEventsReadAt } from "@/lib/notifications/in-app";

type SearchParams = {
  view?: string | string[];
  month?: string | string[];
  day?: string | string[];
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const identity = await requireMember();
  const params = await searchParams;
  const now = new Date();

  const todayKey = zurichDateKey(now);
  const month = resolveMonth(params, todayKey);
  const selectedDay = resolveDay(params, month);

  const [{ upcoming, past }, readAt] = await Promise.all([
    getEventOverview(identity.userId),
    getEventsReadAt(),
  ]);

  const ongoing = upcoming.filter(
    (event) => eventPhase(event.startsAt, event.endsAt, now) === "ongoing",
  );
  const accents = buildMemberAccents([...upcoming, ...past].map((event) => event.organizerId));

  return (
    <>
      <PageHeading
        eyebrow="PIANI DEL GRUPPO"
        title="Eventi"
        action={
          <Link className="button button-dark" href="/events/new" data-sfx="click">
            ＋ Crea evento
          </Link>
        }
      />
      <EventsReadMarker />
      <EventCalendar
        events={[...upcoming, ...past]}
        month={month}
        todayKey={todayKey}
        selectedDay={selectedDay}
        readAt={readAt}
        accents={accents}
      />
      <EventList
        current={ongoing}
        recentPast={past.slice(0, 5)}
        readAt={readAt}
        accents={accents}
      />
    </>
  );
}
