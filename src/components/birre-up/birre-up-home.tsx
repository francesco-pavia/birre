"use client";

import { useState } from "react";

import { FormatMotif } from "@/components/format-motif";
import { BIRRE_UP_ZONES } from "@/lib/birre-up/config";
import type { BirreUpLeaderRow } from "@/lib/birre-up/data";
import { BirreUpGame } from "./birre-up-game";
import { TeamLobby } from "./team-lobby";

function formatTime(ms: number | null): string {
  if (ms === null) return "—";
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
}

export function BirreUpHome({ leaderboard }: { leaderboard: BirreUpLeaderRow[] }) {
  const [playing, setPlaying] = useState(false);
  const [teamLobby, setTeamLobby] = useState(false);

  if (playing) return <BirreUpGame onExit={() => setPlaying(false)} />;
  if (teamLobby) return <TeamLobby onBack={() => setTeamLobby(false)} />;

  return (
    <div className="bu-home">
      <div className="bu-hero">
        <div className="bu-hero-copy">
          <p className="eyebrow">GIOCA · GIOCO SPECIALE</p>
          <h1>Birre Up!</h1>
          <p className="bu-tagline">
            Scala i tetti, salta da un cornicione all’altro e arriva più in alto che puoi.
            Più sali, più i salti si fanno interessanti.
          </p>
        </div>
        <div className="bu-hero-art" aria-hidden="true">
          <FormatMotif kind="birre_up" />
          <span>{BIRRE_UP_ZONES.map((zone) => zone.name).join(" → ")}</span>
        </div>
      </div>

      <div className="bu-mode-grid">
        <section className="bu-mode-card bu-mode-solo">
          <div className="bu-mode-head">
            <span className="bu-mode-glyph" aria-hidden="true">🧗</span>
            <div>
              <h2>Solo</h2>
              <p>Una corsa, un solo obiettivo: la quota più alta che riesci a raggiungere.</p>
            </div>
          </div>
          <ul>
            <li>Cinque zone, ognuna con i suoi ostacoli</li>
            <li>Salsicce da raccogliere lungo la salita</li>
            <li>Checkpoint e ritorno all’ultima zona raggiunta</li>
          </ul>
          <button type="button" className="button" onClick={() => setPlaying(true)}>
            Gioca da solo
          </button>
        </section>

        <section className="bu-mode-card bu-mode-race">
          <div className="bu-mode-head">
            <span className="bu-mode-glyph" aria-hidden="true">⛓️</span>
            <div>
              <h2>A Squadre</h2>
              <p>Birre contro Salsicce, legati da una catena di 2,5 metri. Tu imposti la durata.</p>
            </div>
          </div>
          <ul>
            <li>Squadre prese dall&apos;assegnazione settimanale</li>
            <li>Stanza con codice, pronti e conto alla rovescia</li>
            <li>Vince chi arriva al portale o sale più in alto</li>
          </ul>
          <button type="button" className="button" onClick={() => setTeamLobby(true)}>
            Gioca a squadre
          </button>
        </section>
      </div>

      <section className="bu-records">
        <h2>Classifica Birre Up!</h2>
        <p className="bu-leaderboard-intro">
          Quota massima raggiunta e tempo minimo impiegato per raggiungerla.
        </p>
        {leaderboard.length === 0 ? (
          <p className="muted">Nessuna corsa registrata dal gruppo.</p>
        ) : (
          <ol className="ranking-list bu-leaderboard">
            {leaderboard.map((row) => (
              <li key={row.userId}>
                <span className="rank-number">{row.position}</span>
                <span className="rank-name">
                  {row.displayName}
                  {row.isViewer ? " · Tu" : ""}
                </span>
                <span className="bu-leaderboard-metrics">
                  <strong>{row.bestAltitude} m</strong>
                  <small>{formatTime(row.bestTimeMs)}</small>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
