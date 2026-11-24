import Link from "next/link";

import { MemberAvatar } from "@/components/member-avatar";
import { SectionHeading } from "@/components/ui";
import type { EventCheckinCode, EventDetail } from "@/lib/events/data";

import { EventCheckinPanel } from "./event-checkin-panel";
import {
  EVENT_PHASE_LABELS,
  RSVP_GROUPS,
  eventDateStamp,
  eventPhase,
  formatEventSchedule,
} from "@/lib/events/format";

import { CancelEventForm } from "./cancel-event-form";
import { RsvpPicker } from "./rsvp-picker";

export function EventDetailView({
  event,
  checkinCode,
}: {
  event: EventDetail;
  checkinCode: EventCheckinCode | null;
}) {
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
          <p className="muted event-organizer-line">
            <MemberAvatar userId={event.organizerId} displayName={event.organizerName} />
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

          <RsvpPicker
            eventId={event.id}
            ownStatus={event.ownStatus}
            closed={phase === "past"}
          />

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
                      <MemberAvatar userId={person.userId} displayName={person.displayName} />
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
        </aside>
      </div>

      {checkinCode ? (
        <EventCheckinPanel
          eventId={event.id}
          codes={checkinCode}
          checkins={event.checkins}
        />
      ) : (
        <section className="panel">
          <SectionHeading
            eyebrow="CHECK-IN"
            title={event.checkins.length === 1 ? "1 presente" : `${event.checkins.length} presenti`}
          />
          <p className="muted">
            {event.checkins.length === 0
              ? "Nessuno ha ancora fatto il check-in. Chiedi all’organizzatore il codice durante l’evento."
              : event.checkins.map((checkin) => checkin.displayName).join(" · ")}
          </p>
          <Link className="text-link" href={`/events/${event.id}/check-in`}>
            Vai al check-in ↗
          </Link>
        </section>
      )}
    </>
  );
}
