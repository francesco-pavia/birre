"use client";

import { useState } from "react";

import { DailyChallenge, ChallengeProposal } from "@/components/daily-challenge";
import { DailyPhoto, PhotoProposal } from "@/components/daily-photo";
import { DailyPoll, PollProposal } from "@/components/daily-poll";
import { SectionHeading } from "@/components/ui";
import { TeamChallenges } from "@/components/team-challenges";
import type { DailyActivityView } from "@/lib/daily/data";
import type { TeamChallengesView } from "@/lib/team/data";

export function PlayScreen({
  daily,
  teamChallenges,
}: {
  daily: DailyActivityView | null;
  teamChallenges: TeamChallengesView | null;
}) {
  const [toast, setToast] = useState("");
  const [gameModal, setGameModal] = useState(false);
  const announce = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  return (
    <>
      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
      <div className="play-intro">
        <p>Una cosa al giorno, due sfide a settimana, una partita quando vuoi.</p>
      </div>

      <section className="play-section">
        <SectionHeading eyebrow="OGGI" title="Attività del giorno" />
        {daily ? (
          daily.kind === "photo" ? (
            <DailyPhoto activity={daily} />
          ) : daily.kind === "custom" ? (
            <DailyChallenge activity={daily} />
          ) : (
            <DailyPoll activity={daily} />
          )
        ) : (
          <div className="empty-pool">
            <span>✦</span>
            <p>
              Nessuna attività nel pool per oggi. Proponi una foto, un sondaggio o una
              sfida qui sotto: il sorteggio sceglie per tutto il gruppo.
            </p>
          </div>
        )}
        <div className="proposal-row proposal-row-three">
          <PhotoProposal />
          <PollProposal />
          <ChallengeProposal />
        </div>
      </section>

      <TeamChallenges view={teamChallenges} />

      <section className="play-section">
        <SectionHeading eyebrow="QUANDO VUOI" title="Partite speciali" />
        <p className="muted section-description">
          Crea una partita e invita chi vuoi. Si comincia quando tutti accettano.
        </p>
        <div className="special-grid">
          <SpecialCard
            icon="◉"
            title="Bet"
            text="Fate una scommessa, le quote cambiano con le puntate."
            onClick={() => setGameModal(true)}
          />
          <SpecialCard
            icon="◌"
            title="Ruota"
            text="Estrai un nome tra i partecipanti."
            onClick={() => setGameModal(true)}
          />
          <SpecialCard
            icon="?"
            title="Impostore"
            text="Scoprite chi ha ricevuto il ruolo segreto."
            onClick={() => setGameModal(true)}
          />
        </div>
      </section>

      {gameModal ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGameModal(false);
          }}
        >
          <section
            className="modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <button
              className="modal-close"
              onClick={() => setGameModal(false)}
              aria-label="Chiudi"
              type="button"
            >
              ×
            </button>
            <span className="eyebrow">PARTITE SPECIALI</span>
            <h2 id="modal-title">Crea una partita</h2>
            <p className="muted">
              Scegli un gioco: gli inviti sono simulati in questa anteprima.
            </p>
            <div className="game-pick-list">
              <button
                onClick={() =>
                  announce("Bet demo: specifica opzioni e chiusura in una prossima versione.")
                }
                type="button"
              >
                ◉ <span><strong>Bet</strong><small>Domanda e puntate Birre</small></span>
              </button>
              <button
                onClick={() =>
                  announce("Ruota demo: scegli i partecipanti nella prossima versione.")
                }
                type="button"
              >
                ◌ <span><strong>Ruota</strong><small>Estrazione di un partecipante</small></span>
              </button>
              <button
                onClick={() =>
                  announce("Impostore demo: scegli i partecipanti nella prossima versione.")
                }
                type="button"
              >
                ? <span><strong>Impostore</strong><small>Ruolo segreto e voto</small></span>
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

function SpecialCard({
  icon,
  title,
  text,
  onClick,
}: {
  icon: string;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <article className="special-card">
      <span className="special-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      <button className="text-link" type="button" onClick={onClick}>
        Crea partita ↗
      </button>
    </article>
  );
}
