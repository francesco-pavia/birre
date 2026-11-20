import Link from "next/link";

import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getEventOverview, type EventListItem } from "@/lib/events/data";
import {
  RSVP_LABELS,
  avatarColor,
  eventDateStamp,
  formatEventSchedule,
  formatRelativeTime,
  formatSeasonMonth,
  formatToday,
} from "@/lib/events/format";

export default async function HomePage() {
  const identity = await requireMember();
  const now = new Date();

  const { upcoming, past } = await getEventOverview(identity.userId);
  const nextEvent = upcoming[0] ?? null;
  const recentEvents = [...upcoming, ...past]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);

  return (
    <>
      <PageHeading
        eyebrow={formatToday(now)}
        title="Home"
        action={<span className="season-chip">✦ Stagione di {formatSeasonMonth(now)}</span>}
      />
      <section className="summary-strip" aria-label="Il tuo riepilogo">
        <div><span className="metric-label">LE TUE BIRRE</span><strong className="metric-value">860</strong><span className="muted">questo mese</span></div>
        <div><span className="metric-label">CLASSIFICA</span><strong className="metric-value">3<span className="ordinal">°</span></strong><span className="muted">su 8 amici</span></div>
        <div><span className="metric-label">SQUADRA</span><strong className="team-label birre-text">Birre</strong><span className="muted">Settimana 47</span></div>
      </section>

      <section className="daily-hero" aria-labelledby="daily-heading">
        <div className="daily-photo-art" role="img" aria-label="Illustrazione dimostrativa di una foto di gruppo"><span className="sun-disc"/><span className="hill hill-one"/><span className="hill hill-two"/><span className="photo-caption">ALBUM DI GRUPPO · 2023</span><span className="photo-people">●　●　●　●</span></div>
        <div className="daily-copy"><div className="eyebrow">FOTO DEL GIORNO <span className="live-dot"/> IN CORSO</div><h2 id="daily-heading">Quando è stata scattata?</h2><p>Indovina mese e anno della foto. Una risposta, 50 Birre se ci prendi.</p><Link className="button button-dark" href="/play">Fai la tua ipotesi <span aria-hidden="true">↗</span></Link><span className="daily-footnote">5 di 8 hanno già risposto</span></div>
      </section>

      <div className="content-grid">
        <section className="panel team-panel">
          <SectionHeading eyebrow="FINO A DOMENICA" title="La sfida tra squadre" link="/play" linkLabel="Apri Gioca" />
          <p className="panel-subtitle">Passi di squadra · vince chi ne raccoglie di più</p>
          <div className="versus-board"><div className="team-score"><span className="team-name birre-text"><i className="team-dot birre-dot"/>Birre <b className="you-tag">TU</b></span><strong>42.680</strong><small>passi</small><span className="score-line"><i style={{ width: "62%" }}/></span></div><span className="versus">VS</span><div className="team-score"><span className="team-name salsicce-text"><i className="team-dot salsicce-dot"/>Salsicce</span><strong>38.920</strong><small>passi</small><span className="score-line coral-line"><i style={{ width: "56%" }}/></span></div></div>
          <div className="panel-foot"><span><i className="live-dot"/> 2 sfide in corso</span><span>Termina domenica alle 23:59</span></div>
        </section>

        <UpcomingEventPanel event={nextEvent} />
      </div>

      <ActivityPanel events={recentEvents} now={now} />
    </>
  );
}

function UpcomingEventPanel({ event }: { event: EventListItem | null }) {
  if (!event) {
    return (
      <section className="panel event-panel">
        <SectionHeading eyebrow="PROSSIMO EVENTO" title="Il prossimo piano" link="/events" linkLabel="Tutti gli eventi" />
        <div className="event-empty">
          <span aria-hidden="true">✳</span>
          <p>Nessun evento in programma. Proponi tu il prossimo piano.</p>
          <Link className="text-link" href="/events/new">Crea evento ↗</Link>
        </div>
      </section>
    );
  }

  const stamp = eventDateStamp(event.startsAt);
  const total = event.counts.going + event.counts.maybe + event.counts.cantGo;
  const participants =
    event.counts.going === 1 ? "1 partecipante" : `${event.counts.going} partecipanti`;
  const summary = total === 0 ? "Nessuna risposta" : participants;

  return (
    <section className="panel event-panel">
      <SectionHeading eyebrow="PROSSIMO EVENTO" title="Il prossimo piano" link="/events" linkLabel="Tutti gli eventi" />
      <div className="event-preview">
        <div className="date-stamp" aria-hidden="true">
          <strong>{stamp.day}</strong>
          <span>{stamp.month}</span>
        </div>
        <div>
          <h3>
            <Link href={`/events/${event.id}`}>{event.title}</Link>
          </h3>
          <p>
            {formatEventSchedule(event.startsAt, event.endsAt)}
            <br />
            {event.location ?? "Luogo da decidere"}
          </p>
        </div>
      </div>
      <div className="panel-foot">
        <span>
          {summary}
          {event.ownStatus ? ` · ${RSVP_LABELS[event.ownStatus]}` : ""}
        </span>
        <Link className="text-link" href={`/events/${event.id}`}>
          {event.ownStatus ? "Apri evento" : "Rispondi all’invito"} ↗
        </Link>
      </div>
    </section>
  );
}

function ActivityPanel({ events, now }: { events: EventListItem[]; now: Date }) {
  return (
    <section className="activity-panel panel">
      <SectionHeading eyebrow="DAL GRUPPO" title="È successo" link="/events" linkLabel="Tutti gli eventi" />

      {events.length === 0 ? (
        <p className="muted">
          Ancora nessuna attività. Quando qualcuno propone un evento, lo vedi qui.
        </p>
      ) : (
        <div className="activity-list">
          {events.map((event) => {
            const initial = Array.from(event.organizerName)[0]?.toUpperCase() ?? "?";

            return (
              <div className="activity-row" key={event.id}>
                <span className={`avatar avatar-${avatarColor(event.organizerName)}`}>
                  {initial}
                </span>
                <p>
                  <strong>{event.organizerName}</strong> ha proposto {event.title}
                  <small>{formatRelativeTime(event.createdAt, now)}</small>
                </p>
                <Link className="text-link" href={`/events/${event.id}`}>
                  Apri ↗
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
