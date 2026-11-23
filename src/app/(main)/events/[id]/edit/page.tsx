import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { EventForm } from "@/components/events/event-form";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getEventDetail } from "@/lib/events/data";
import { instantToZurichWallClock } from "@/lib/events/time";

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const identity = await requireMember();
  const { id } = await params;

  const event = await getEventDetail(id, identity.userId);
  if (!event) notFound();
  if (!event.isOrganizer) redirect(`/events/${event.id}`);

  return (
    <>
      <Link className="back-link" href={`/events/${event.id}`}>
        ← Torna all&apos;evento
      </Link>
      <PageHeading eyebrow="MODIFICA EVENTO" title={event.title} />

      <section className="panel event-form-panel">
        <EventForm
          mode="edit"
          event={{
            id: event.id,
            title: event.title,
            description: event.description ?? "",
            location: event.location ?? "",
            startsAt: instantToZurichWallClock(event.startsAt),
            endsAt: event.endsAt ? instantToZurichWallClock(event.endsAt) : "",
          }}
        />
      </section>
    </>
  );
}
