"use client";

import { useState } from "react";

import { FormatMotif } from "@/components/format-motif";
import { BIRRE_UP_ZONES } from "@/lib/birre-up/config";
import type { BirreUpLeaderRow, BirreUpStats } from "@/lib/birre-up/data";
import { BirreUpGame } from "./birre-up-game";

export function BirreUpHome({
  stats,
  leaderboard,
}: {
  stats: BirreUpStats;
  leaderboard: BirreUpLeaderRow[];
}) {
  const [playing, setPlaying] = useState(false);

  if (playing) return <BirreUpGame onExit={() => setPlaying(false)} />;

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
            <span className="bu-mode-glyph" aria-hidden="true">🏁</span>
            <div>
              <h2>Gara</h2>
              <p>Da 2 a 8 giocatori nella stessa corsa, con stanza, pronti e conto alla rovescia.</p>
            </div>
          </div>
          <ul>
            <li>Stanza con codice e lista giocatori</li>
            <li>Posizioni e quote in tempo reale</li>
            <li>Vincitore al traguardo o per quota massima</li>
          </ul>
          <p className="bu-mode-note">Disponibile nella prossima fase dello sviluppo.</p>
          <button type="button" className="button" disabled>
            Gara in arrivo
          </button>
        </section>
      </div>

      <section className="bu-records">
        <h2>I tuoi record</h2>
        <div className="bu-record-grid">
          <div><span>Quota record</span><strong>{Math.round(stats.bestAltitude)} m</strong></div>
          <div><span>Corse completate</span><strong>{stats.totalRuns}</strong></div>
          <div><span>Salsicce totali</span><strong>🌭 {stats.totalSalsicce}</strong></div>
          <div>
            <span>Ultima corsa</span>
            <strong>
              {stats.lastRun
                ? `${Math.round(stats.lastRun.maxAltitude)} m · ${stats.lastRun.birreAwarded} 🍺`
                : "—"}
            </strong>
          </div>
        </div>
        <p className="bu-footnote">
          Quota, tempo e salsicce sono salvati nel tuo account. Le Birre seguono i limiti giornalieri
          e appaiono nel tuo libretto e in Classifica.
        </p>
      </section>

      <section className="bu-records">
        <h2>Classifica Birre Up!</h2>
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
                <strong>{row.bestAltitude} m</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
