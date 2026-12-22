"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { BirrevisionActionForm } from "@/components/birrevision/action-form";
import { createBirrevision, joinBirrevisionRoom } from "@/lib/birrevision/actions";
import type {
  BirrevisionCategory,
  BirrevisionLeaderEntry,
  BirrevisionListItem,
  BirrevisionOpenLobby,
} from "@/lib/birrevision/types";

function JoinRoomButton({
  gameId,
  title,
  hostName,
  players,
  roundsTotal,
}: {
  gameId: string;
  title: string;
  hostName: string;
  players: number;
  roundsTotal: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <>
      <button
        type="button"
        className="brv-game-link"
        disabled={pending}
        onClick={() => {
          setError("");
          startTransition(async () => {
            const result = await joinBirrevisionRoom(gameId);
            if (result.status === "error" || !result.createdGameId) {
              setError(result.message);
              return;
            }
            router.push(`/play/birrevision/${result.createdGameId}`);
          });
        }}
      >
        <span>
          <strong>{title}</strong>
          <small>
            {hostName} · {players} giocatori · {roundsTotal} round
          </small>
        </span>
        <span aria-hidden="true">{pending ? "…" : "Entra →"}</span>
      </button>
      {error ? <p className="auth-alert" role="alert">{error}</p> : null}
    </>
  );
}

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
  openLobbies,
}: {
  games: BirrevisionListItem[];
  categories: BirrevisionCategory[];
  leaderboard: BirrevisionLeaderEntry[];
  openLobbies: BirrevisionOpenLobby[];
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
          <h2>Stanze aperte</h2>
          {openLobbies.length === 0 ? (
            <p className="brv-empty">Nessuna stanza aperta. Creane una per iniziare.</p>
          ) : (
            <ul className="brv-game-list">
              {openLobbies.map((lobby) => (
                <li key={lobby.id}>
                  <JoinRoomButton
                    gameId={lobby.id}
                    title={lobby.title}
                    hostName={lobby.hostName}
                    players={lobby.players}
                    roundsTotal={lobby.roundsTotal}
                  />
                </li>
              ))}
            </ul>
          )}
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
