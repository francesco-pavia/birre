"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { FormatMotif } from "@/components/format-motif";
import { BIRRE_UP_ZONE } from "@/lib/birre-up/config";
import { loadBirreUpRecord } from "@/lib/birre-up/records";
import type { BirreUpRecord } from "@/lib/birre-up/types";
import { BirreUpGame } from "./birre-up-game";

const EMPTY: BirreUpRecord = { bestAltitude: 0, bestTimeMs: null, totalSalsicce: 0, runs: 0 };

export function BirreUpHome() {
  const [playing, setPlaying] = useState(false);
  const [record, setRecord] = useState<BirreUpRecord>(EMPTY);

  useEffect(() => {
    queueMicrotask(() => setRecord(loadBirreUpRecord()));
  }, []);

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
          <div className="bu-hero-actions">
            <button type="button" className="button" onClick={() => setPlaying(true)}>
              Inizia a scalare
            </button>
            <Link className="button outline" href="/play/partite">
              Torna alle partite
            </Link>
          </div>
        </div>
        <div className="bu-hero-art" aria-hidden="true">
          <FormatMotif kind="birre_up" />
          <span>{BIRRE_UP_ZONE.name}</span>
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
            <li>Tetti, parapetti e piattaforme in movimento</li>
            <li>Salsicce da raccogliere lungo la salita</li>
            <li>Ricaduta e ritorno al punto di partenza</li>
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
        <h2>I tuoi record locali</h2>
        <div className="bu-record-grid">
          <div><span>Quota record</span><strong>{Math.round(record.bestAltitude)} m</strong></div>
          <div><span>Corse completate</span><strong>{record.runs}</strong></div>
          <div><span>Salsicce totali</span><strong>🌭 {record.totalSalsicce}</strong></div>
          <div>
            <span>Miglior tempo in quota record</span>
            <strong>{record.bestTimeMs === null ? "—" : `${Math.floor(record.bestTimeMs / 1000)} s`}</strong>
          </div>
        </div>
        <p className="bu-footnote">
          In questa anteprima i record restano su questo dispositivo. La classifica condivisa e i premi 🍺
          arrivano con l’integrazione del Solo.
        </p>
      </section>

      <section className="bu-controls">
        <h2>Controlli</h2>
        <div className="bu-controls-grid">
          <div><strong>Desktop</strong><span>WASD per muoverti, Spazio per saltare, Shift per correre. Trascina per orbitare, rotella per lo zoom.</span></div>
          <div><strong>Telefono</strong><span>Leva a sinistra per muoverti, pulsanti a destra per salto e corsa. Trascina lo schermo per orbitare.</span></div>
        </div>
      </section>
    </div>
  );
}
