import Link from "next/link";

import { PageHeading } from "@/components/ui";
import { getDailyActivity } from "@/lib/daily/data";
import { formatToday } from "@/lib/events/format";
import { getGamesOverview } from "@/lib/games/data";
import { getTeamChallenges } from "@/lib/team/data";

const DAILY_LABELS = {
  poll: "Sondaggio",
  photo: "Foto del giorno",
  custom: "Sfida del giorno",
} as const;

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
  }[] = [
    {
      href: "/play/giornaliera",
      eyebrow: "OGGI",
      title: "Attività del giorno",
      description: "Vota, indovina la data o completa la sfida di oggi, e proponi nuove idee.",
      status: daily ? DAILY_LABELS[daily.kind] : "Nessuna attività nel pool",
    },
    {
      href: "/play/squadre",
      eyebrow: "SETTIMANA",
      title: "Sfide di squadra",
      description: "Contributi teste a testa, sfida dentro la squadra e nuove proposte.",
      status: teamChallenges ? "Sfide della settimana aperte" : "Settimana non ancora pronta",
    },
    {
      href: "/play/partite",
      eyebrow: "QUANDO VUOI",
      title: "Partite speciali",
      description: "Inviti, scommesse, ruolo dell’impostore e risultati delle partite.",
      status: pendingInvites > 0 ? `${pendingInvites} inviti in attesa` : "Nessun invito in attesa",
    },
    {
      href: "/play/crea",
      eyebrow: "NUOVE PROPOSTE",
      title: "Crea un gioco",
      description: "Avvia una partita o proponi una nuova sfida di squadra.",
      status: "Scegli cosa creare",
    },
    {
      href: "/play/pool",
      eyebrow: "IL TUO CONTRIBUTO",
      title: "Il tuo pool",
      description: "Le proposte che hai inviato e il loro stato nel pool del gruppo.",
      status: "Proposte e stato",
    },
  ];

  return (
    <>
      <PageHeading eyebrow={`OGGI · ${formatToday()}`} title="Gioca" />
      <div className="play-intro">
        <p>Una cosa al giorno, due sfide a settimana, una partita quando vuoi.</p>
      </div>
      <div className="play-panel-grid">
        {panels.map((panel) => (
          <Link className="play-panel" href={panel.href} key={panel.href}>
            <span className="eyebrow">{panel.eyebrow}</span>
            <h2>{panel.title}</h2>
            <p>{panel.description}</p>
            <span className="play-panel-status">{panel.status}</span>
            <span className="play-panel-action" aria-hidden="true">
              Apri →
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
