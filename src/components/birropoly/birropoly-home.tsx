"use client";

import Link from "next/link";

import { BirropolyActionForm } from "@/components/birropoly/action-form";
import { createBirropoly } from "@/lib/birropoly/actions";
import { formatBirre, modeLabel, phaseLabel, TAGLINE } from "@/lib/birropoly/config";
import type {
  BirropolyLeaderEntry,
  BirropolyListItem,
} from "@/lib/birropoly/types";

export function BirropolyHome({
  games,
  members,
  leaderboard,
}: {
  games: BirropolyListItem[];
  members: { id: string; displayName: string }[];
  leaderboard: BirropolyLeaderEntry[];
}) {
  const active = games.filter((game) => !["finished", "cancelled", "voided"].includes(game.status));
  const finished = games.filter((game) => ["finished", "cancelled", "voided"].includes(game.status));

  return (
    <div className="birro-home">
      <section className="birro-cover">
        <p className="eyebrow">GIOCO SPECIALE · BIRRE CALDE</p>
        <h1>BIRROPOLY</h1>
        <p className="birro-tagline">{TAGLINE}</p>
        <p className="birro-cover-note">
          Un tabellone da 40 caselle, immobili da comprare, Tavoli da costruire e affitti da riscuotere. Tutto in 🌭,
          convertito in 🍺 solo a partita finita.
        </p>
      </section>

      <div className="birro-home-grid">
        <section className="birro-panel">
          <details open>
            <summary>
              <h2>Nuova partita</h2>
            </summary>
            <BirropolyActionForm
              action={createBirropoly}
              buttons={[{ label: "Crea la partita" }]}
            >
              <label className="field">
                <span>Nome della partita</span>
                <input name="title" required minLength={3} maxLength={80} defaultValue="Birropoly del venerdì" />
              </label>
              <div className="birro-choice-row">
                <label className="checkbox-field">
                  <input type="radio" name="mode" value="individual" defaultChecked />
                  <strong>Individuale</strong>
                </label>
                <label className="checkbox-field">
                  <input type="radio" name="mode" value="teams" />
                  <strong>Squadre · Birre vs Salsicce</strong>
                </label>
              </div>
              <fieldset className="birro-invitees">
                <legend>Invita i giocatori (2–8 in totale)</legend>
                <label className="checkbox-field">
                  <input type="checkbox" name="plays" value="false" />
                  <span>Non gioco io (sarò organizzatore)</span>
                </label>
                {members.map((member) => (
                  <label className="checkbox-field" key={member.id}>
                    <input type="checkbox" name="user_id" value={member.id} />
                    <span>{member.displayName}</span>
                  </label>
                ))}
              </fieldset>
              <div className="birro-settings-grid">
                <label className="field">
                  <span>🌭 per 1 🍺</span>
                  <input type="number" name="conversion_rate" min={10} step={10} defaultValue={100} />
                </label>
                <label className="field">
                  <span>Tempo di voto (secondi)</span>
                  <input type="number" name="vote_seconds" min={5} max={300} step={5} defaultValue={30} />
                </label>
                <label className="field">
                  <span>Durata turno (secondi)</span>
                  <input type="number" name="turn_seconds" min={15} max={600} step={15} defaultValue={90} />
                </label>
              </div>
            </BirropolyActionForm>
          </details>
        </section>

        <section className="birro-panel">
          <h2>Partite attive</h2>
          {active.length === 0 ? (
            <p className="birro-empty">Nessuna partita in corso. Creane una o accetta un invito.</p>
          ) : (
            <ul className="birro-game-list">
              {active.map((game) => (
                <li key={game.id}>
                  <Link href={`/play/birropoly/${game.id}`} className="birro-game-link">
                    <span>
                      <strong>{game.title}</strong>
                      <small>
                        {modeLabel(game.mode)} · {game.players} giocatori · {phaseLabel(game.phase)}
                      </small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  {game.myInvite === "pending" ? <span className="birro-invite-tag">Invito in attesa</span> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="birro-panel">
          <h2>Cronologia</h2>
          {finished.length === 0 ? (
            <p className="birro-empty">Nessuna partita conclusa.</p>
          ) : (
            <ul className="birro-game-list">
              {finished.slice(0, 8).map((game) => (
                <li key={game.id}>
                  <Link href={`/play/birropoly/${game.id}`} className="birro-game-link">
                    <span>
                      <strong>{game.title}</strong>
                      <small>{game.status === "finished" ? "Conclusa" : "Annullata"}</small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="birro-panel">
          <h2>Classifica Birropoly</h2>
          {leaderboard.every((entry) => entry.birre === 0) ? (
            <p className="birro-empty">Ancora nessuna Birra convertita.</p>
          ) : (
            <ol className="birro-leaderboard">
              {leaderboard.map((entry, index) => (
                <li key={entry.userId}>
                  <span className="birro-rank">{index + 1}°</span>
                  <span>{entry.displayName}</span>
                  <strong>{formatBirre(entry.birre)}</strong>
                  <small>{entry.matches} partite</small>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="birro-panel birro-rules">
          <details>
            <summary>
              <h2>Regole</h2>
            </summary>
            <ul>
              <li>40 caselle: 22 immobili, 4 Birrifici, 2 Servizi, 3 Serata Imprevista, 3 Cassa Comune, 2 tasse e 4 angoli.</li>
              <li>Si lanciano due dadi generati dal server. Con un doppio si rigioca; tre doppi consecutivi portano al Centro di Disintossicazione.</li>
              <li>Superare Partenza vale 200 🌭. Le tasse e gli affitti vengono pagati automaticamente.</li>
              <li>Per costruire serve il gruppo di colore completo: prima si mettono fino a 4 Tavoli, poi si upgrada a Birrificio.</li>
              <li>Gli immobili ipotecati non producono affitto e non si possono sviluppare.</li>
              <li>Al Centro si può pagare 50 🌭, usare una carta di uscita o provare i dadi per tre turni.</li>
              <li>In modalità squadre, Birre e Salsicce condividono cassa e immobili: le decisioni collettive vanno a maggioranza, con parità decisa dal giocatore di turno e timeout di 30 secondi con esito negativo.</li>
              <li>A partita finita le 🌭 liquide diventano 🍺: 100 🌭 = 1 🍺, arrotondando per difetto. Il tasso è bloccato all’inizio.</li>
              <li>Partite annullate, abbandonate o incomplete non convertono nulla.</li>
            </ul>
          </details>
        </section>
      </div>
    </div>
  );
}
