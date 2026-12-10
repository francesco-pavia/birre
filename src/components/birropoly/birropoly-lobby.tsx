"use client";

import Link from "next/link";

import { BirropolyActionForm } from "@/components/birropoly/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { cancelGame } from "@/lib/games/actions";
import {
  respondBirropolyInvite,
  setBirropolyTeam,
  startBirropoly,
} from "@/lib/birropoly/actions";
import { formatSalsicce, modeLabel, teamLabel } from "@/lib/birropoly/config";
import type { BirropolyState } from "@/lib/birropoly/types";

const CANCEL_INITIAL: { status: "idle"; message?: string } = { status: "idle" };

export function BirropolyLobby({ state, viewerId }: { state: BirropolyState; viewerId: string }) {
  const pending = state.invitations.filter((invite) => invite.status === "pending");
  const myInvite = state.invitations.find((invite) => invite.userId === viewerId);
  const canStart = state.isHost && state.gameStatus === "inviting" && pending.length === 0;

  return (
    <div className="birro-lobby">
      <header className="birro-game-header">
        <div>
          <p className="eyebrow">BIRROPOLY · LOBBY</p>
          <h1>{state.title}</h1>
          <p className="birro-note">{modeLabel(state.mode)} · Partenza da {formatSalsicce(state.rules.startingCapital)}</p>
        </div>
        <Link className="back-link" href="/play/birropoly">
          ← Torna a Birropoly
        </Link>
      </header>

      <div className="birro-lobby-grid">
        <section className="birro-lobby-card">
          <h2>Giocatori</h2>
          <ul className="birro-lobby-list">
            {state.participants.map((participant) => {
              const assigned = state.lobbyTeams.find((team) => team.userId === participant.userId);
              return (
                <li key={participant.userId}>
                  <span>{participant.displayName}</span>
                  {state.mode === "teams" ? (
                    state.isHost ? (
                      <div className="birro-choice-row">
                        {(["birre", "salsicce"] as const).map((team) => (
                          <BirropolyActionForm
                            key={team}
                            action={setBirropolyTeam}
                            gameId={state.id}
                            fields={[
                              { name: "user_id", value: participant.userId },
                              { name: "team", value: team },
                            ]}
                            buttons={[
                              {
                                label: teamLabel(team),
                                outline: assigned?.team !== team,
                              },
                            ]}
                            compact
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="birro-note">{assigned ? teamLabel(assigned.team) : "Squadra da assegnare"}</span>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
          {state.participants.length < 2 ? <p className="birro-note">Servono almeno due giocatori.</p> : null}
        </section>

        <section className="birro-lobby-card">
          <h2>Inviti</h2>
          {state.invitations.length === 0 ? <p className="birro-note">Nessun invito inviato.</p> : null}
          <ul className="birro-lobby-list">
            {state.invitations.map((invite) => (
              <li key={invite.userId}>
                <span>{invite.displayName}</span>
                <span className="birro-note">{invite.status === "pending" ? "In attesa" : invite.status === "accepted" ? "Accettato" : "Rifiutato"}</span>
              </li>
            ))}
          </ul>
          {myInvite?.status === "pending" ? (
            <div className="birro-choice-row">
              <BirropolyActionForm
                action={respondBirropolyInvite}
                gameId={state.id}
                fields={[{ name: "decision", value: "accept" }]}
                buttons={[{ label: "Accetta invito" }]}
                compact
              />
              <BirropolyActionForm
                action={respondBirropolyInvite}
                gameId={state.id}
                fields={[{ name: "decision", value: "decline" }]}
                buttons={[{ label: "Rifiuta", outline: true }]}
                compact
              />
            </div>
          ) : null}
        </section>

        <section className="birro-lobby-card">
          <h2>Impostazioni</h2>
          <dl className="birro-card-stats">
            <div>
              <dt>Conversione</dt>
              <dd>{state.rules.conversionRate} 🌭 = 1 🍺</dd>
            </div>
            <div>
              <dt>Tempo turno</dt>
              <dd>{state.rules.turnSeconds} secondi</dd>
            </div>
            <div>
              <dt>Voto squadra</dt>
              <dd>{state.rules.voteSeconds} secondi · in caso di parità decide il giocatore di turno</dd>
            </div>
            <div>
              <dt>Capitale</dt>
              <dd>{formatSalsicce(state.rules.startingCapital)} a giocatore</dd>
            </div>
          </dl>
          {canStart ? (
            <BirropolyActionForm
              action={startBirropoly}
              gameId={state.id}
              buttons={[{ label: "Avvia la partita" }]}
              compact
            />
          ) : state.isHost && pending.length > 0 ? (
            <p className="birro-note">Attendi che tutti gli invitati accettino prima di avviare.</p>
          ) : null}
          {state.isHost && state.gameStatus === "inviting" ? (
            <details className="birro-details">
              <summary>Gestione partita</summary>
              <ConfirmAction
                action={cancelGame}
                initial={CANCEL_INITIAL}
                label="Annulla partita"
                confirmLabel="Annulla la partita"
                description="La partita verrà annullata. Nessuna Salsicca sarà convertita in Birre."
                fields={{ game_id: state.id }}
              />
            </details>
          ) : null}
        </section>
      </div>
    </div>
  );
}
