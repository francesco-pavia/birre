import Link from "next/link";
import { notFound } from "next/navigation";

import { CheckInForm } from "@/components/events/check-in-form";
import { SectionHeading, PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getEventDetail } from "@/lib/events/data";
import { formatEventSchedule } from "@/lib/events/format";

type SearchParams = { code?: string | string[] };

export default async function CheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const identity = await requireMember();
  const { id } = await params;
  const { code } = await searchParams;

  const event = await getEventDetail(id, identity.userId);
  if (!event) notFound();

  const initialCode = (typeof code === "string" ? code : "").slice(0, 64);
  const alreadyCheckedIn = event.checkins.some(
    (checkin) => checkin.userId === identity.userId,
  );

  return (
    <>
      <Link className="back-link" href={`/events/${event.id}`}>
        ← Torna all&apos;evento
      </Link>
      <PageHeading eyebrow="CHECK-IN" title={event.title} />
      <section className="panel checkin-panel">
        <SectionHeading eyebrow="PRESENZE" title="Segna la tua presenza" />
        <p className="muted">{formatEventSchedule(event.startsAt, event.endsAt)}</p>
        <p>
          Inquadra il QR che ti mostra l’organizzatore, oppure scrivi il codice
          manuale. Il check-in vale 25 🍺, l’organizzatore riceve 10 🍺 per ogni
          partecipante, ed è disponibile solo mentre l’evento è in corso.
        </p>
        <CheckInForm
          eventId={event.id}
          initialCode={initialCode}
          alreadyCheckedIn={alreadyCheckedIn}
        />
      </section>

      {event.checkins.length > 0 ? (
        <section className="panel">
          <SectionHeading
            eyebrow="GRUPPO"
            title={`Già presenti (${event.checkins.length})`}
          />
          <ul className="checkin-list">
            {event.checkins.map((checkin) => (
              <li key={checkin.userId}>{checkin.displayName}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
