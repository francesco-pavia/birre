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
import { getScoringOverview } from "@/lib/scoring/data";
import {
  TEAM_LABELS,
  formatPoints,
  formatWeekRange,
} from "@/lib/scoring/format";
import type { TeamName } from "@/lib/supabase/database.types";

const TEAM_TEXT_CLASS: Record<TeamName, string> = {
  birre: "birre-text",
  salsicce: "salsicce-text",
};

export default async function HomePage() {
  const identity = await requireMember();
  const now = new Date();

  const [eventOverview, scoring] = await Promise.all([
    getEventOverview(identity.userId),
    getScoringOverview(),
  ]);
  const { upcoming, past } = eventOverview;
  const nextEvent = upcoming[0] ?? null;
  const recentEvents = [...upcoming, ...past]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);

  const weekRange = formatWeekRange(scoring.teamWeek.startsAt, scoring.teamWeek.endsAt);
  const totalTeamPoints = scoring.teamWeek.scores.birre + scoring.teamWeek.scores.salsicce;
  const birreWidth =
    totalTeamPoints > 0
      ? Math.round((scoring.teamWeek.scores.birre / totalTeamPoints) * 100)
      : 0;
  const salsicceWidth =
    totalTeamPoints > 0
      ? Math.round((scoring.teamWeek.scores.salsicce / totalTeamPoints) * 100)
      : 0;

  return (
    <>
      <PageHeading
        eyebrow={formatToday(now)}
        title="Home"
        action={<span className="season-chip">✦ Stagione di {formatSeasonMonth(now)}</span>}
      />
      <section className="summary-strip" aria-label="Il tuo riepilogo">
        <div>
          <span className="metric-label">LE TUE BIRRE</span>
          <strong className="metric-value">{formatPoints(scoring.score)}</strong>
          <span className="muted">questo mese</span>
        </div>
        <div>
          <span className="metric-label">CLASSIFICA</span>
          <strong className="metric-value">
            {scoring.position > 0 ? scoring.position : "—"}
            {scoring.position > 0 ? <span className="ordinal">°</span> : null}
          </strong>
          <span className="muted">su {scoring.memberCount} amici</span>
        </div>
        <div>
          <span className="metric-label">SQUADRA</span>
          <strong
            className={`team-label ${
              scoring.team ? TEAM_TEXT_CLASS[scoring.team] : ""
            }`}
          >
            {scoring.team ? TEAM_LABELS[scoring.team] : "—"}
          </strong>
          <span className="muted">{weekRange}</span>
        </div>
      </section>

      <section className="daily-hero" aria-labelledby="daily-heading">
        <div className="daily-photo-art" role="img" aria-label="Illustrazione dimostrativa di una foto di gruppo"><span className="sun-disc"/><span className="hill hill-one"/><span className="hill hill-two"/><span className="photo-caption">ALBUM DI GRUPPO · 2023</span><span className="photo-people">●　●　●　●</span></div>
        <div className="daily-copy"><div className="eyebrow">FOTO DEL GIORNO <span className="live-dot"/> IN CORSO</div><h2 id="daily-heading">Quando è stata scattata?</h2><p>Indovina mese e anno della foto. Una risposta, 50 Birre se ci prendi.</p><Link className="button button-dark" href="/play">Fai la tua ipotesi <span aria-hidden="true">↗</span></Link><span className="daily-footnote">5 di 8 hanno già risposto</span></div>
      </section>

      <div className="content-grid">
        <section className="panel team-panel">
          <SectionHeading
            eyebrow={`SETTIMANA · ${weekRange.toUpperCase()}`}
            title="La sfida tra squadre"
            link="/ranking"
            linkLabel="Classifica"
          />
          <p className="panel-subtitle">
            Punti di squadra · a fine settimana vanno a tutti i membri
          </p>
          <div className="versus-board">
            <div className="team-score">
              <span className="team-name birre-text">
                <i className="team-dot birre-dot" />
                Birre {scoring.team === "birre" ? <b className="you-tag">TU</b> : null}
              </span>
              <strong>{formatPoints(scoring.teamWeek.scores.birre)}</strong>
              <small>punti</small>
              <span className="score-line">
                <i style={{ width: `${birreWidth}%` }} />
              </span>
            </div>
            <span className="versus">VS</span>
            <div className="team-score">
              <span className="team-name salsicce-text">
                <i className="team-dot salsicce-dot" />
                Salsicce {scoring.team === "salsicce" ? <b className="you-tag">TU</b> : null}
              </span>
              <strong>{formatPoints(scoring.teamWeek.scores.salsicce)}</strong>
              <small>punti</small>
              <span className="score-line coral-line">
                <i style={{ width: `${salsicceWidth}%` }} />
              </span>
            </div>
          </div>
          <div className="panel-foot">
            <span><i className="live-dot" /> Le sfide arrivano dal pool</span>
            <span>Termina domenica alle 23:59</span>
          </div>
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
