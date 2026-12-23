"use client";

import { useRouter } from "next/navigation";

import { BirrevisionActionForm } from "@/components/birrevision/action-form";
import { BirrevisionBackLink } from "@/components/birrevision/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import {
  cancelBirrevision,
  leaveBirrevision,
  setBirrevisionReady,
  startBirrevision,
} from "@/lib/birrevision/actions";
import { BIRREVISION_INITIAL_STATE, type BirrevisionState } from "@/lib/birrevision/types";
import { avatarColor } from "@/lib/events/format";

const CATEGORY_LABELS: Record<string, string> = {
  sanremo: "Sanremo",
  classici: "Classici italiani",
  anni_80: "Anni 80",
  anni_90: "Anni 90",
  anni_2000: "Anni 2000",
  pop: "Pop italiano",
  rock: "Rock italiano",
  rap: "Rap e hip-hop",
  estati: "Hit dell’estate",
  eurovision: "Eurovision",
};

export function BirrevisionLobby({ state, viewerId }: { state: BirrevisionState; viewerId: string }) {
  const router = useRouter();
  const me = state.players.find((player) => player.userId === viewerId);
  const canStart = state.isHost && state.players.length >= state.minPlayers;

  return (
    <div className="brv-lobby">
      <section className="brv-lobby-cover">
        <p className="eyebrow">GIOCA · BIRREVISION</p>
        <h1>{state.title}</h1>
        <p className="brv-tagline">Indovina la canzone.</p>
      </section>

      <BirrevisionBackLink />

      <section className="brv-panel">
        <h2>Stanza aperta</h2>
        <p className="brv-note">
          La stanza è visibile a tutti i membri in «Stanze aperte» sulla pagina Birrevision:
          gli amici possono entrare direttamente senza codice.
        </p>
      </section>

      <section className="brv-panel">
        <h2>Giocatori ({state.players.length})</h2>
        <ul className="brv-player-list">
          {state.players.map((player) => (
            <li key={player.userId} className="brv-player">
              <span className={`avatar avatar-${avatarColor(player.displayName)}`} aria-hidden="true">
                {Array.from(player.displayName)[0]?.toUpperCase() ?? "?"}
              </span>
              <span className="brv-player-name">
                <strong>{player.displayName}</strong>
                {player.userId === viewerId ? <small>TU</small> : null}
                {player.isHost ? <small>Organizzatore</small> : null}
              </span>
              <span className={player.ready ? "brv-ready brv-ready--on" : "brv-ready"}>
                {player.ready ? "Pronto ✓" : "Non pronto"}
              </span>
            </li>
          ))}
        </ul>
        {!me?.ready ? (
          <BirrevisionActionForm
            action={setBirrevisionReady}
            gameId={state.id}
            fields={[{ name: "ready", value: "true" }]}
            buttons={[{ label: "Sono pronto" }]}
            compact
          />
        ) : (
          <BirrevisionActionForm
            action={setBirrevisionReady}
            gameId={state.id}
            fields={[{ name: "ready", value: "false" }]}
            buttons={[{ label: "Annulla preparazione", outline: true }]}
            compact
          />
        )}
      </section>

      <section className="brv-panel">
        <h2>Impostazioni della partita</h2>
        <ul className="brv-settings-list">
          <li>
            <strong>{state.roundsTotal}</strong> round
          </li>
          <li>
            Minimo <strong>{state.minPlayers}</strong> giocatori
          </li>
          <li>
            <strong>{state.answerSeconds}s</strong> per rispondere
          </li>
          <li>
            <strong>{state.conversionRate} 🌭</strong> per 1 🍺
          </li>
        </ul>
        <p className="brv-note">
          Categorie: {state.categories.map((slug) => CATEGORY_LABELS[slug] ?? slug).join(", ")}
        </p>
        <p className="brv-note">
          Punteggio: {state.rules.titleBoth} 🌭 titolo + artista, {state.rules.titleOnly} 🌭 solo titolo,
          {state.rules.artistOnly ?? 50} 🌭 solo artista, fino a +{state.rules.speedBonusMax} 🌭 di bonus velocità.
        </p>
      </section>

      <section className="brv-panel">
        {canStart ? (
          <BirrevisionActionForm
            action={startBirrevision}
            gameId={state.id}
            buttons={[{ label: "Avvia Birrevision" }]}
            compact
          />
        ) : (
          <p className="brv-note">
            {state.isHost
              ? `Servono almeno ${state.minPlayers} giocatori per iniziare.`
              : "Attendi che l’organizzatore avvii la partita."}
          </p>
        )}
        <div className="review-buttons">
          <BirrevisionActionForm
            action={leaveBirrevision}
            gameId={state.id}
            buttons={[{ label: "Esci dalla stanza", outline: true }]}
            compact
          />
          {state.isHost ? (
            <ConfirmAction
              action={cancelBirrevision}
              initial={BIRREVISION_INITIAL_STATE}
              label="Annulla la stanza"
              confirmLabel="Annulla la stanza"
              description="La stanza verrà chiusa e nessuna Salsicca sarà convertita in Birre."
              fields={{ game_id: state.id }}
              className="button button-danger"
              onSuccess={() => router.push("/play/birrevision")}
            />
          ) : null}
        </div>
      </section>

    </div>
  );
}
