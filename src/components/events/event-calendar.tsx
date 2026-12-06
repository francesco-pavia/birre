import Link from "next/link";
import type { CSSProperties } from "react";

import { MemberAvatar } from "@/components/member-avatar";
import type { MemberAccents } from "@/lib/events/accents";
import type { EventListItem } from "@/lib/events/data";
import {
  buildCalendarMonth,
  eventsByCalendarDay,
  formatDayLabel,
  monthFromKey,
  monthKey,
  zurichDateKey,
  type MonthRef,
} from "@/lib/events/calendar";
import { formatEventSchedule, formatEventTime, RSVP_LABELS } from "@/lib/events/format";

type EventCalendarProps = {
  events: EventListItem[];
  month: MonthRef;
  todayKey: string;
  selectedDay: string | null;
  readAt: string | null;
  accents: MemberAccents;
};

const WEEKDAYS = [
  { short: "Lun", long: "Lunedì" },
  { short: "Mar", long: "Martedì" },
  { short: "Mer", long: "Mercoledì" },
  { short: "Gio", long: "Giovedì" },
  { short: "Ven", long: "Venerdì" },
  { short: "Sab", long: "Sabato" },
  { short: "Dom", long: "Domenica" },
] as const;

const MAX_CHIPS = 3;
const MAX_TICKS = 4;

function eventCountLabel(count: number): string {
  return `${count} ${count === 1 ? "evento" : "eventi"}`;
}

function accentStyle(accent: string | undefined): CSSProperties {
  return { "--member-accent": accent ?? "var(--gold)" } as CSSProperties;
}

export function EventCalendar({
  events,
  month,
  todayKey,
  selectedDay,
  readAt,
  accents,
}: EventCalendarProps) {
  const calendar = buildCalendarMonth(month, todayKey);
  const byDay = eventsByCalendarDay(events);
  const monthHref = (ref: MonthRef) => `/events?month=${monthKey(ref)}`;
  const dayHref = (key: string) => `${monthHref(month)}&day=${key}`;
  const selectedEvents = selectedDay ? (byDay.get(selectedDay) ?? []) : [];

  return (
    <section className="panel event-calendar-panel" aria-labelledby="event-calendar-title">
      <div className="event-calendar-head">
        <div>
          <span className="eyebrow">CALENDARIO DEL GRUPPO</span>
          <h2 id="event-calendar-title">{calendar.label}</h2>
        </div>
        <nav className="event-calendar-nav" aria-label="Scegli il mese">
          <Link className="calendar-nav-button" href={monthHref(calendar.prev)} aria-label="Mese precedente">
            ←
          </Link>
          <Link className="calendar-nav-today" href="/events">
            Oggi
          </Link>
          <Link className="calendar-nav-button" href={monthHref(calendar.next)} aria-label="Mese successivo">
            →
          </Link>
        </nav>
      </div>

      <table className="event-calendar-grid">
        <caption className="sr-only">
          Calendario degli eventi del gruppo per {calendar.label}. Seleziona un giorno per vedere
          tutti gli eventi di quella data.
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday.long} scope="col">
                <abbr title={weekday.long}>{weekday.short}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {calendar.weeks.map((week) => (
            <tr key={week[0].key}>
              {week.map((day) => {
                const dayEvents = byDay.get(day.key) ?? [];
                const hidden = dayEvents.length - MAX_CHIPS;
                const classes = [
                  "calendar-cell",
                  day.inMonth ? "" : "calendar-cell-out",
                  day.isToday ? "calendar-cell-today" : "",
                  selectedDay === day.key ? "calendar-cell-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <td className={classes} key={day.key}>
                    {day.inMonth ? (
                      <Link
                        className="calendar-day-link"
                        href={dayHref(day.key)}
                        data-sfx="click"
                        aria-current={selectedDay === day.key ? "date" : undefined}
                        aria-label={`${formatDayLabel(day.key)}, ${eventCountLabel(dayEvents.length)}`}
                      >
                        <time className="calendar-day-number" dateTime={day.key}>
                          {day.day}
                        </time>
                        {day.isToday ? <span className="calendar-today-label">OGGI</span> : null}
                        {dayEvents.length > 0 ? (
                          <span className="calendar-ticks" aria-hidden="true">
                            {Array.from({ length: Math.min(dayEvents.length, MAX_TICKS) }, (_, index) => (
                              <i className="calendar-tick" key={index} />
                            ))}
                          </span>
                        ) : null}
                      </Link>
                    ) : (
                      <time className="calendar-day-number calendar-day-out" dateTime={day.key}>
                        {day.day}
                      </time>
                    )}
                    <div className="calendar-chips">
                      {dayEvents.slice(0, MAX_CHIPS).map((event) => {
                        const continues = day.key !== zurichDateKey(event.startsAt);
                        return (
                          <Link
                            className={`calendar-chip${continues ? " calendar-chip-continues" : ""}`}
                            href={`/events/${event.id}`}
                            key={event.id}
                            title={event.title}
                            style={accentStyle(accents[event.organizerId])}
                          >
                            <span className="sr-only">Organizzato da {event.organizerName}. </span>
                            <span className="calendar-chip-time">
                              {continues ? "↔" : formatEventTime(event.startsAt)}
                            </span>
                            <span className="calendar-chip-title">{event.title}</span>
                            {readAt !== null && event.createdAt > readAt ? (
                              <span className="event-new">Nuovo</span>
                            ) : null}
                          </Link>
                        );
                      })}
                      {hidden > 0 ? (
                        <Link
                          className="calendar-more"
                          data-sfx="click"
                          href={
                            day.inMonth
                              ? dayHref(day.key)
                              : `/events?month=${monthKey(monthFromKey(day.key))}&day=${day.key}`
                          }
                        >
                          +{hidden} altri
                        </Link>
                      ) : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {selectedDay ? (
        <section className="calendar-day-detail" aria-labelledby="calendar-day-title">
          <div className="calendar-day-detail-head">
            <h3 id="calendar-day-title">
              {formatDayLabel(selectedDay)} · <strong>{selectedEvents.length}</strong>{" "}
              {selectedEvents.length === 1 ? "evento" : "eventi"}
            </h3>
            <Link className="text-link" href={monthHref(month)}>
              Chiudi giorno ✕
            </Link>
          </div>
          {selectedEvents.length === 0 ? (
            <p className="muted">Nessun evento in questa giornata.</p>
          ) : (
            <ul className="calendar-day-list">
              {selectedEvents.map((event) => (
                <li
                  className="calendar-day-row"
                  key={event.id}
                  style={accentStyle(accents[event.organizerId])}
                >
                  <MemberAvatar
                    userId={event.organizerId}
                    displayName={event.organizerName}
                    className="calendar-avatar"
                  />
                  <Link href={`/events/${event.id}`}>
                    <strong>{event.title}</strong>
                    <small>
                      {formatEventSchedule(event.startsAt, event.endsAt)} ·{" "}
                      {event.location ?? "Luogo da decidere"} · {event.organizerName}
                    </small>
                    {readAt !== null && event.createdAt > readAt ? (
                      <span className="event-new">Nuovo</span>
                    ) : null}
                  </Link>
                  <span className={`rsvp-badge rsvp-${event.ownStatus ?? "none"}`}>
                    {event.ownStatus ? RSVP_LABELS[event.ownStatus] : "Nessuna risposta"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </section>
  );
}
