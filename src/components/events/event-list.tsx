import Link from "next/link";

import { SectionHeading } from "@/components/ui";
import type { EventListItem, RsvpCounts } from "@/lib/events/data";
import { RSVP_LABELS, eventDateStamp, formatEventSchedule } from "@/lib/events/format";

export type EventView = "upcoming" | "past";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function rsvpSummary(counts: RsvpCounts): string {
  const total = counts.going + counts.maybe + counts.cantGo;
  if (total === 0) return "Nessuna risposta per ora";

  return `${plural(counts.going, "partecipante", "partecipanti")} · ${plural(total, "risposta", "risposte")}`;
}

function EventCard({ event }: { event: EventListItem }) {
  const stamp = eventDateStamp(event.startsAt);

  return (
    <article className="event-card">
      <div className="date-stamp" aria-hidden="true">
        <strong>{stamp.day}</strong>
        <span>{stamp.month}</span>
      </div>
      <div className="event-details">
        <span className="eyebrow">{formatEventSchedule(event.startsAt, event.endsAt)}</span>
        <h3>
          <Link href={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p>{event.location ?? "Luogo da decidere"}</p>
        <small>
          {event.organizerName} · {rsvpSummary(event.counts)}
        </small>
      </div>
      <div className="event-card-side">
        <span className={`rsvp-badge rsvp-${event.ownStatus ?? "none"}`}>
          {event.ownStatus ? RSVP_LABELS[event.ownStatus] : "Nessuna risposta"}
        </span>
        <Link className="text-link" href={`/events/${event.id}`}>
          Dettagli ↗
        </Link>
      </div>
    </article>
  );
}

export function EventList({ events, view }: { events: EventListItem[]; view: EventView }) {
  return (
    <div className="events-layout">
      <section className="panel">
        <SectionHeading
          eyebrow="CALENDARIO"
          title={view === "past" ? "Eventi passati" : "Prossimi eventi"}
        />

        <nav className="event-tabs" aria-label="Filtra gli eventi">
          <Link href="/events" aria-current={view === "upcoming" ? "page" : undefined}>
            In programma
          </Link>
          <Link
            href="/events?view=past"
            aria-current={view === "past" ? "page" : undefined}
          >
            Passati
          </Link>
        </nav>

        {events.length === 0 ? (
          <div className="event-empty">
            <span aria-hidden="true">✳</span>
            <p>
              {view === "past"
                ? "Nessun evento passato. Gli eventi restano visibili per 30 giorni dopo la loro fine."
                : "Nessun evento in programma. Quando qualcuno propone un piano, lo trovi qui."}
            </p>
          </div>
        ) : (
          <div className="event-list">
            {events.map((event) => (
              <EventCard event={event} key={event.id} />
            ))}
          </div>
        )}
      </section>

      <aside className="panel event-note">
        <span className="eyebrow">COME FUNZIONA</span>
        <h2>Un posto per organizzarsi.</h2>
        <p>
          Eventi serve a proporre un piano e raccogliere le risposte. Per parlarne, il gruppo
          continua a usare la chat di sempre.
        </p>
        <span className="event-note-mark">✳</span>
      </aside>
    </div>
  );
}
