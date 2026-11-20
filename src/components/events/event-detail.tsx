import Link from "next/link";

import { SectionHeading } from "@/components/ui";
import type { EventDetail } from "@/lib/events/data";
import {
  EVENT_PHASE_LABELS,
  RSVP_GROUPS,
  RSVP_LABELS,
  avatarColor,
  eventDateStamp,
  eventPhase,
  formatEventSchedule,
} from "@/lib/events/format";

import { CancelEventForm } from "./cancel-event-form";

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

export function EventDetailView({ event }: { event: EventDetail }) {
  const phase = eventPhase(event.startsAt, event.endsAt);
  const stamp = eventDateStamp(event.startsAt);
  const total = event.counts.going + event.counts.maybe + event.counts.cantGo;

  const groups = RSVP_GROUPS.map((group) => ({
    ...group,
    people: event.responses.filter((response) => response.status === group.status),
  })).filter((group) => group.people.length > 0);

  return (
    <>
      <Link className="back-link" href="/events">
        ← Tutti gli eventi
      </Link>

      <header className="event-detail-heading">
        <div className="date-stamp date-stamp-large" aria-hidden="true">
          <strong>{stamp.day}</strong>
          <span>{stamp.month}</span>
        </div>
        <div className="event-detail-heading-copy">
          <span className="eyebrow">{EVENT_PHASE_LABELS[phase]}</span>
          <h1>{event.title}</h1>
          <p className="muted">
            Organizzato da {event.organizerName}
            {event.isOrganizer ? " (tu)" : ""}
          </p>
        </div>
        {event.isOrganizer ? (
          <div className="event-organizer-actions">
            <Link className="button button-outline" href={`/events/${event.id}/edit`}>
              Modifica
            </Link>
            <CancelEventForm eventId={event.id} />
          </div>
        ) : null}
      </header>

      <div className="event-detail-layout">
        <section className="panel">
          <SectionHeading eyebrow="DETTAGLI" title="Il piano" />

          <dl className="event-facts">
            <div>
              <dt>Quando</dt>
              <dd>{formatEventSchedule(event.startsAt, event.endsAt)}</dd>
            </div>
            <div>
              <dt>Dove</dt>
              <dd>{event.location ?? "Da decidere"}</dd>
            </div>
          </dl>

          {event.description ? (
            <div className="event-description">
              <h2>Note dell&apos;organizzatore</h2>
              <p>{event.description}</p>
            </div>
          ) : null}

          {phase === "past" ? (
            <p className="event-closed-note">
              Le risposte sono chiuse. L&apos;evento resta visibile per 30 giorni.
            </p>
          ) : null}
        </section>

        <aside className="panel event-rsvp-panel">
          <SectionHeading
            eyebrow="RISPOSTE"
            title={total === 1 ? "1 risposta" : `${total} risposte`}
          />

          <p className="event-self-rsvp">
            La tua risposta:{" "}
            <span className={`rsvp-badge rsvp-${event.ownStatus ?? "none"}`}>
              {event.ownStatus ? RSVP_LABELS[event.ownStatus] : "Nessuna"}
            </span>
          </p>

          {groups.length === 0 ? (
            <p className="muted">Nessuno ha ancora risposto.</p>
          ) : (
            groups.map((group) => (
              <div className="event-rsvp-group" key={group.status}>
                <h3>
                  {group.label} <span>{group.people.length}</span>
                </h3>
                <ul>
                  {group.people.map((person) => (
                    <li key={person.userId}>
                      <span className={`avatar avatar-${avatarColor(person.displayName)}`}>
                        {initialOf(person.displayName)}
                      </span>
                      <span>
                        {person.displayName}
                        {person.isViewer ? " (tu)" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}

          <p className="event-rsvp-note">
            Le risposte restano aperte fino alla fine dell&apos;evento.
          </p>
        </aside>
      </div>
    </>
  );
}
