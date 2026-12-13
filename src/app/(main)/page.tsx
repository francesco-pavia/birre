import Link from "next/link";

import { FormatMotif } from "@/components/format-motif";
import { HomeShortcuts } from "@/components/home-shortcuts";
import { FortuneWidget } from "@/components/fortune-widget";
import { MemberAvatar } from "@/components/member-avatar";
import { SeasonEmblem } from "@/components/season-emblem";
import { StreakWidget } from "@/components/streak-widget";
import { TeamProgress } from "@/components/team-progress";
import { PageHeading, SectionHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getDailyActivity } from "@/lib/daily/data";
import { getEventOverview, type EventListItem } from "@/lib/events/data";
import { getFortuneOverview } from "@/lib/fortune/data";
import { getMemberProfile } from "@/lib/profile/data";
import {
  RSVP_LABELS,
  eventDateStamp,
  formatEventSchedule,
  formatRelativeTime,
  formatToday,
} from "@/lib/events/format";
import { getScoringOverview } from "@/lib/scoring/data";
import { getTeamChallenges } from "@/lib/team/data";
import {
  TEAM_LABELS,
  formatBirre,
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

  const [eventOverview, scoring, daily, teamChallenges, ownProfile, fortune] = await Promise.all([
    getEventOverview(identity.userId),
    getScoringOverview(),
    getDailyActivity(),
    getTeamChallenges(),
    getMemberProfile(identity.userId),
    getFortuneOverview(),
  ]);
  const headToHead = teamChallenges?.headToHead ?? null;
  const hasHeadToHeadProgress = Boolean(
    headToHead?.progress &&
      (headToHead.progress.birre > 0 || headToHead.progress.salsicce > 0),
  );
  const headToHeadNote = !headToHead
    ? "Nessuna sfida testa a testa questa settimana."
    : hasHeadToHeadProgress
      ? null
      : "Ancora nessun contributo approvato.";
  const { upcoming, past } = eventOverview;
  const nextEvent = upcoming[0] ?? null;
  const recentEvents = [...upcoming, ...past]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);

  const weekRange = formatWeekRange(scoring.teamWeek.startsAt, scoring.teamWeek.endsAt);

  const isPhoto = daily?.kind === "photo";
  const isChallenge = daily?.kind === "custom";
  const isMeme = daily?.kind === "meme";
  const dailyLabel = isPhoto
    ? "FOTO DEL GIORNO"
    : isChallenge
      ? "SFIDA DEL GIORNO"
      : isMeme
        ? "MAKE IT MEME"
        : "SONDAGGIO";
  const dailyImageUrl = isPhoto
    ? daily?.photoUrl
    : isMeme
      ? daily?.memeTemplateUrl
      : null;
  const dailyImageAlt = isPhoto
    ? "Foto del gruppo da datare"
    : "Template del meme del giorno";
  const dailyPitch = isPhoto
    ? "Indovina mese e anno della foto: 50 🍺 se ci prendi."
    : isChallenge
      ? `Completa la sfida e invia la prova: ${daily?.challenge?.reward ?? 0} 🍺 dopo la revisione.`
      : isMeme
        ? "Crea il tuo meme sul template di oggi: 10 🍺 per ogni voto ricevuto."
        : "25 🍺 per votare, altre 25 🍺 se scegli l’opzione più votata.";
  const guessed = Boolean(daily && daily.myGuessMonth !== null && daily.myGuessYear !== null);
  const voted = Boolean(daily && daily.myOption !== null);
  const submission = daily?.mySubmission ?? null;
  const memeSubmitted = Boolean(daily && daily.myMemeId !== null);
  const memeVoted = Boolean(daily && daily.myMemeVoteId !== null);
  const participationLabel =
    !daily
      ? null
      : isPhoto
        ? guessed
          ? "Ipotesi registrata"
          : null
        : isChallenge
          ? submission
            ? submission.status === "approved"
              ? "Sfida completata"
              : submission.status === "rejected"
                ? "Prova da rifare"
                : "Prova in revisione"
            : null
          : isMeme
            ? memeSubmitted && memeVoted
              ? "Meme e voto registrati"
              : memeSubmitted
                ? "Meme inviato"
                : memeVoted
                  ? "Voto registrato"
                  : null
            : voted
              ? "Voto registrato"
              : null;
  const dailyAction = daily
    ? daily.status === "closed"
      ? "Guarda com’è andata"
      : isPhoto
        ? guessed
          ? "Vedi il tuo stato"
          : "Fai la tua ipotesi"
        : isChallenge
          ? submission
            ? "Vedi il tuo stato"
            : "Completa la sfida"
          : isMeme
            ? memeSubmitted
              ? memeVoted
                ? "Vedi il tuo stato"
                : "Vota gli altri meme"
              : "Crea il tuo meme"
            : voted
              ? "Vedi il tuo stato"
              : "Vota ora"
    : "Proponi un’attività";
  const dailyProgress = daily
    ? isMeme
      ? `${daily.memeTotalVotes} voti · 10 🍺 a voto`
      : isChallenge
        ? `${daily.completedCount ?? 0} di ${daily.eligible} hanno completato`
        : `${daily.totalVotes} di ${daily.eligible} ${isPhoto ? "hanno risposto" : "hanno votato"}`
    : "Un’attività al giorno, scelta dal pool";

  return (
    <>
      <PageHeading
        eyebrow={formatToday(now)}
        title="Home"
        action={
          <div className="heading-actions">
            <SeasonEmblem now={now} />
          </div>
        }
      />
      <HomeShortcuts />
      <section className="summary-strip" aria-label="Il tuo riepilogo">
        <div>
          <span className="metric-label">LE TUE BIRRE</span>
          <strong className="metric-value">{formatBirre(scoring.score)}</strong>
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

      <div className="streak-widget-grid">
        <StreakWidget current={ownProfile?.participation.streak.current ?? 0} />
        <FortuneWidget nextSpinAt={fortune.lastSpin?.nextSpinAt ?? null} />
      </div>

      <section className="daily-hero" aria-labelledby="daily-heading">
        {dailyImageUrl ? (
          <div className="daily-hero-media">
            {/* Private, short-lived signed URL: keep it out of the image optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="daily-photo-image daily-hero-photo"
              src={dailyImageUrl}
              alt={dailyImageAlt}
            />
          </div>
        ) : (
          <div className="daily-poll-art" aria-hidden="true">
            {isMeme && daily?.status !== "closed" ? (
              <FormatMotif kind="meme" variant="play" />
            ) : (
              <strong>
                {daily?.status === "closed"
                  ? "✓"
                  : isPhoto
                    ? "50"
                    : isChallenge
                      ? String(daily?.challenge?.reward ?? "✦")
                      : "25+25"}
                <span className="daily-poll-glyph" aria-hidden="true">🍺</span>
              </strong>
            )}
            <small>
              {daily?.status === "closed"
                ? "RISULTATO PRONTO"
                : isMeme
                  ? "10 🍺 PER VOTO"
                  : "BIRRE IN PALIO"}
            </small>
          </div>
        )}
        <div className="daily-copy">
          <div className="eyebrow">
            {dailyLabel} <span className="live-dot" />{" "}
            {daily?.status === "closed" ? "CHIUSO" : "IN CORSO"}
          </div>
          <h2 id="daily-heading">{daily?.title ?? "Nessuna attività, per ora"}</h2>
          <p>
            {daily
              ? dailyPitch
              : "Il pool è vuoto: proponi tu la foto o la domanda del giorno e il sorteggio la assegnerà al gruppo."}
          </p>
          {participationLabel ? (
            <span className="daily-participation">
              <i className="live-dot" aria-hidden="true" /> {participationLabel}
            </span>
          ) : null}
          <Link className="button button-dark" href="/play/giornaliera">
            {dailyAction} <span aria-hidden="true">↗</span>
          </Link>
          <span className="daily-footnote">{dailyProgress}</span>
        </div>
      </section>

      <div className="content-grid">
        <section className="panel team-panel">
          <SectionHeading
            eyebrow={`SETTIMANA · ${weekRange.toUpperCase()}`}
            title="La sfida testa a testa"
            link="/play/squadre"
            linkLabel="Sfide di squadra"
          />
          <p className="panel-subtitle">
            Contributi approvati · chi ha il totale più alto prende 200 🍺 a fine settimana
          </p>
          <TeamProgress
            birre={headToHead?.progress?.birre ?? 0}
            salsicce={headToHead?.progress?.salsicce ?? 0}
            unit={headToHead?.unit}
            myTeam={scoring.team}
            note={headToHeadNote}
          />
          <div className="panel-foot">
            <span><i className="live-dot" /> Controllati da un Salsicciaro Maggiore</span>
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
            return (
              <div className="activity-row" key={event.id}>
                <MemberAvatar userId={event.organizerId} displayName={event.organizerName} />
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
