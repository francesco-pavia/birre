import Link from "next/link";

import { EventForm } from "@/components/events/event-form";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";

export default async function NewEventPage() {
  await requireMember();

  return (
    <>
      <Link className="back-link" href="/events">
        ← Tutti gli eventi
      </Link>
      <PageHeading eyebrow="NUOVO EVENTO" title="Proponi un piano" />

      <section className="panel event-form-panel">
        <EventForm mode="create" />
      </section>
    </>
  );
}
