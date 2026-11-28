import Link from "next/link";

import { FormatMotif, type FormatMotifKind } from "@/components/format-motif";
import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";
import { getGamesOverview } from "@/lib/games/data";
import { getTeamChallenges } from "@/lib/team/data";

const DAILY_LABELS = {
  poll: "Sondaggio",
  photo: "Foto del giorno",
  custom: "Sfida del giorno",
  meme: "Make it Meme",
} as const;

const DAILY_MOTIFS = {
  poll: "ballot",
  photo: "frame",
  custom: "target",
  meme: "meme",
} as const;

type PanelTone = "live" | "alert" | "muted";

export default async function PlayPage() {
  const [daily, teamChallenges, games] = await Promise.all([
    getDailyActivity(),
    getTeamChallenges(),
    getGamesOverview(),
  ]);

  const pendingInvites = games.games.filter((game) => game.myInvite === "pending").length;

  const panels: {
    href: string;
    eyebrow: string;
    title: string;
    description: string;
    status: string;
    motif: FormatMotifKind;
    tone: PanelTone;
    badge?: number;
    hero?: boolean;
  }[] = [
    {
      href: "/play/giornaliera",
      eyebrow: "OGGI",
      title: "Attività del giorno",
      description: "Vota, indovina la data o completa la sfida di oggi, e proponi nuove idee.",
      status: daily ? DAILY_LABELS[daily.kind] : "Nessuna attività nel pool",
      motif: daily ? DAILY_MOTIFS[daily.kind] : "target",
      tone: daily ? "live" : "muted",
      hero: true,
    },
    {
      href: "/play/squadre",
      eyebrow: "SETTIMANA",
      title: "Sfide di squadra",
      description: "Contributi teste a testa, sfida all'interno della squadra e nuove proposte.",
      status: teamChallenges ? "Sfide della settimana aperte" : "Settimana non ancora pronta",
      motif: "flag",
      tone: teamChallenges ? "live" : "muted",
    },
    {
      href: "/play/partite",
      eyebrow: "QUANDO VUOI",
      title: "Partite speciali",
      description: "Crea una partita, invita chi vuoi e consulta i risultati.",
      status: pendingInvites > 0 ? `${pendingInvites} inviti in attesa` : "Nessun invito in attesa",
      motif: "games",
      tone: pendingInvites > 0 ? "alert" : "muted",
      badge: pendingInvites,
    },
    {
      href: "/play/crea",
      eyebrow: "NUOVE PROPOSTE",
      title: "Crea un gioco",
      description: "Proponi nuove attività giornaliere e sfide di squadra.",
      status: "Nuove proposte",
      motif: "plus",
      tone: "muted",
    },
    {
      href: "/play/pool",
      eyebrow: "IL TUO CONTRIBUTO",
      title: "Il tuo pool",
      description: "Le proposte che hai inviato e il loro stato nel pool del gruppo.",
      status: "Proposte e stato",
      motif: "stack",
      tone: "muted",
    },
  ];

  return (
    <>
      <PageHeading eyebrow={`OGGI · ${formatToday()}`} title="Gioca" />
      <div className="play-panel-grid">
        {panels.map((panel) => (
          <Link
            className={panel.hero ? "play-panel play-panel-hero" : "play-panel"}
            href={panel.href}
            key={panel.href}
          >
            <span className="play-panel-top">
              <FormatMotif kind={panel.motif} />
              <span className="eyebrow">
                {panel.eyebrow}
                {panel.badge ? <span className="panel-badge">{panel.badge}</span> : null}
              </span>
            </span>
            <h2>{panel.title}</h2>
            <p>{panel.description}</p>
            <span className="play-panel-bottom">
              <span className={`play-panel-status ${panel.tone}`}>{panel.status}</span>
              <span className="play-panel-action" aria-hidden="true">
                Apri →
              </span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
