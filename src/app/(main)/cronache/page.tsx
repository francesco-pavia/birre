import Link from "next/link";

import { CronacheReadMarker } from "@/components/cronache-read-marker";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getCronacheArchive } from "@/lib/cronache/data";
import { formatCronacheWeek } from "@/lib/cronache/format";

export const metadata = { title: "Cronache di Birre · Birre Calde" };

function formatPublishedAt(value: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Zurich",
  }).format(new Date(value));
}

export default async function CronachePage() {
  await requireMember();
  const entries = await getCronacheArchive();

  return (
    <>
      <CronacheReadMarker />
      <PageHeading eyebrow="ARCHIVIO" title="Cronache di Birre" />
      <p className="panel-subtitle">
        Ogni lunedì alle 12:00 una nuova cronaca ripercorre la settimana del gruppo.
      </p>

      {entries.length === 0 ? (
        <section className="panel cronache-empty">
          <h2>La prima cronaca arriva presto</h2>
          <p>
            Non è ancora stata pubblicata nessuna Cronaca. Torna lunedì alle 12:00 oppure
            controlla più tardi.
          </p>
          <Link className="text-link" href="/">
            Torna alla Home ↗
          </Link>
        </section>
      ) : (
        <div className="cronache-list">
          {entries.map((entry) => (
            <article className="panel cronache-entry" key={entry.weekStart}>
              <div className="cronache-entry-head">
                <div>
                  <span className="eyebrow">SETTIMANA</span>
                  <h2>{formatCronacheWeek(entry.weekStart)}</h2>
                </div>
                {entry.generator === "stub" ? (
                  <span className="cronache-demo-chip">Modalità dimostrativa · AI non configurata</span>
                ) : null}
              </div>
              <p className="cronache-text">{entry.content}</p>
              <div className="panel-foot">
                <span>
                  Pubblicata il {entry.publishedAt ? formatPublishedAt(entry.publishedAt) : "—"}
                </span>
                <span>Generata il {formatPublishedAt(entry.generatedAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
