"use client";

import Link from "next/link";

import { BirrevisionActionForm } from "@/components/birrevision/action-form";
import { createBirrevision, joinBirrevision } from "@/lib/birrevision/actions";
import type {
  BirrevisionCategory,
  BirrevisionLeaderEntry,
  BirrevisionListItem,
} from "@/lib/birrevision/types";

function phaseLabel(phase: string): string {
  if (phase === "lobby") return "In attesa";
  if (phase === "playing" || phase === "paused") return "In corso";
  if (phase === "finished") return "Finita";
  return "Annullata";
}

export function BirrevisionHome({
  games,
  categories,
  leaderboard,
}: {
  games: BirrevisionListItem[];
  categories: BirrevisionCategory[];
  leaderboard: BirrevisionLeaderEntry[];
}) {
  const open = games.filter((game) => ["lobby", "playing", "paused"].includes(game.phase));
  const finished = games.filter((game) => !["lobby", "playing", "paused"].includes(game.phase));

  return (
    <div className="brv-home">
      <section className="brv-cover">
        <p className="eyebrow">GIOCA · GIOCO MUSICALE</p>
        <h1>BIRREVISION</h1>
        <p className="brv-tagline">Indovina la canzone.</p>
        <p className="brv-cover-note">
          Ascolti tutti lo stesso brano nello stesso momento, poi indovini titolo e artista.
          Chi risponde meglio e più in fretta guadagna 🌭. A fine partita il vincitore converte
          i propri 🌭 in 🍺.
        </p>
        <p className="brv-cover-rate">1.000 🌭 = 10 🍺 · massimo 100 🍺 al giorno da Birrevision</p>
      </section>

      <div className="brv-home-grid">
        <section className="brv-panel">
          <details open>
            <summary>
              <h2>Crea una stanza</h2>
            </summary>
            <BirrevisionActionForm
              action={createBirrevision}
              buttons={[{ label: "Crea la stanza" }]}
            >
              <label className="field">
                <span>Nome della partita</span>
                <input name="title" required minLength={3} maxLength={140} defaultValue="Birrevision" />
              </label>
              <fieldset className="brv-categories">
                <legend>Categorie musicali</legend>
                {categories.map((category) => (
                  <label className="checkbox-field" key={category.slug}>
                    <input type="checkbox" name="categories" value={category.slug} defaultChecked={category.slug === "sanremo"} />
                    <span>{category.label}</span>
                  </label>
                ))}
              </fieldset>
              <div className="brv-settings-grid">
                <label className="field">
                  <span>Round</span>
                  <input name="rounds" type="number" min={1} max={20} defaultValue={10} />
                </label>
                <label className="field">
                  <span>Giocatori minimi</span>
                  <input name="min_players" type="number" min={1} max={8} defaultValue={1} />
                </label>
                <label className="field">
                  <span>Secondi di risposta</span>
                  <input name="answer_seconds" type="number" min={10} max={120} defaultValue={30} />
                </label>
                <label className="field">
                  <span>Attesa prima del brano (s)</span>
                  <input name="lead_seconds" type="number" min={3} max={30} defaultValue={8} />
                </label>
                <label className="field">
                  <span>Timeout presenza (s)</span>
                  <input name="heartbeat_timeout" type="number" min={10} max={120} defaultValue={30} />
                </label>
                <label className="field">
                  <span>🌭 per 1 🍺</span>
                  <input name="conversion_rate" type="number" min={10} step={10} defaultValue={100} />
                </label>
              </div>
            </BirrevisionActionForm>
          </details>
        </section>

        <section className="brv-panel">
          <details open>
            <summary>
              <h2>Entra in una stanza</h2>
            </summary>
            <BirrevisionActionForm action={joinBirrevision} buttons={[{ label: "Entra" }]}>
              <label className="field">
                <span>Codice stanza</span>
                <input name="code" required minLength={4} maxLength={8} placeholder="ABC123" autoCapitalize="characters" />
              </label>
            </BirrevisionActionForm>
          </details>
        </section>
      </div>

      <section className="brv-panel">
        <h2>Le tue partite</h2>
        {games.length === 0 ? (
          <p className="brv-empty">Nessuna partita. Crea una stanza o entra con un codice.</p>
        ) : (
          <ul className="brv-game-list">
            {[...open, ...finished].map((game) => (
              <li key={game.id}>
                <Link href={`/play/birrevision/${game.id}`} className="brv-game-link">
                  <span>
                    <strong>{game.title}</strong>
                    <small>
                      {game.code} · {game.roundsTotal} round · {phaseLabel(game.phase)}
                    </small>
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="brv-panel">
        <h2>Classifica Birrevision</h2>
        {leaderboard.length === 0 ? (
          <p className="brv-empty">Ancora nessuna partita completata.</p>
        ) : (
          <ol className="ranking-list">
            {leaderboard.map((entry) => (
              <li key={entry.userId}>
                <span className="rank-number">{entry.position}°</span>
                <span className="rank-name">{entry.displayName}</span>
                <span className="brv-metric">{entry.salsicce} 🌭</span>
                <span className="brv-metric">{entry.birre} 🍺</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
