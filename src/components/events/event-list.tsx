import Link from "next/link";
import type { CSSProperties } from "react";

import { SectionHeading } from "@/components/ui";
import type { MemberAccents } from "@/lib/events/accents";
import type { EventListItem, RsvpCounts } from "@/lib/events/data";
import { RSVP_LABELS, eventDateStamp, formatEventSchedule } from "@/lib/events/format";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function rsvpSummary(counts: RsvpCounts): string {
  const total = counts.going + counts.maybe + counts.cantGo;
  if (total === 0) return "Nessuna risposta per ora";

  return `${plural(counts.going, "partecipante", "partecipanti")} · ${plural(total, "risposta", "risposte")}`;
}

function accentStyle(accent: string | undefined): CSSProperties {
  return { "--member-accent": accent ?? "var(--gold)" } as CSSProperties;
}

function EventCard({
  event,
  isNew,
  accent,
}: {
  event: EventListItem;
  isNew: boolean;
  accent: string | undefined;
}) {
  const stamp = eventDateStamp(event.startsAt);

  return (
    <article className="event-card">
      <div className="date-stamp" aria-hidden="true">
        <strong>{stamp.day}</strong>
        <span>{stamp.month}</span>
      </div>
      <div className="event-details">
        <span className="eyebrow">
          {formatEventSchedule(event.startsAt, event.endsAt)}
          {isNew ? <span className="event-new">Nuovo</span> : null}
        </span>
        <h3>
          <Link href={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p>{event.location ?? "Luogo da decidere"}</p>
        <small>
          <i className="member-dot" style={accentStyle(accent)} aria-hidden="true" />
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

export function EventList({
  current,
  recentPast,
  readAt,
  accents,
}: {
  current: EventListItem[];
  recentPast: EventListItem[];
  readAt: string | null;
  accents: MemberAccents;
}) {
  return (
    <section className="panel events-list-panel">
      <div className="events-list-section">
        <SectionHeading eyebrow="IN CORSO" title="Eventi in corso" />
        {current.length === 0 ? (
          <div className="event-empty">
            <span aria-hidden="true">🍺</span>
            <p>Nessun evento in corso adesso. I prossimi piani sono nel calendario.</p>
          </div>
        ) : (
          <div className="event-list">
            {current.map((event) => (
              <EventCard
                event={event}
                key={event.id}
                isNew={readAt !== null && event.createdAt > readAt}
                accent={accents[event.organizerId]}
              />
            ))}
          </div>
        )}
      </div>

      <div className="events-list-section events-list-history">
        <SectionHeading eyebrow="STORIA" title="Ultimi eventi" />
        {recentPast.length === 0 ? (
          <div className="event-empty">
            <span aria-hidden="true">📖</span>
            <p>Nessun evento passato di recente.</p>
          </div>
        ) : (
          <div className="event-list">
            {recentPast.map((event) => (
              <EventCard
                event={event}
                key={event.id}
                isNew={readAt !== null && event.createdAt > readAt}
                accent={accents[event.organizerId]}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
