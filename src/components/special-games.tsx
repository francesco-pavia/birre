"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { ConfirmAction } from "@/components/confirm-action";
import { WheelStage } from "@/components/wheel-stage";
import {
  cancelGame,
  castVote,
  closeBet,
  closeImpostor,
  createBet,
  createImpostor,
  createWheel,
  inviteToGame,
  setCreatorPlays,
  placeBet,
  recordOutcome,
  respondToInvite,
  startGame,
  voidGame,
} from "@/lib/games/actions";
import type { GameView, GamesView, StartedGame } from "@/lib/games/data";
import { formatBirre } from "@/lib/scoring/format";

const INITIAL: DailyActionState = { status: "idle" };

type Action = (
  previous: DailyActionState,
  formData: FormData,
) => Promise<DailyActionState>;

function ActionForm({
  action,
  fields = [],
  children,
  buttons,
  compact = false,
}: {
  action: Action;
  fields?: { name: string; value: string }[];
  children?: ReactNode;
  buttons: { label: string; value?: string; name?: string; outline?: boolean }[];
  compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);

  return (
    <form action={formAction} className={compact ? "game-inline-form" : "form-stack"}>
      {fields.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}
      {children}
      <div className="review-buttons">
        {buttons.map((button) => (
          <button
            key={button.label}
            className={`button ${button.outline ? "button-outline" : "button-dark"}`}
            type="submit"
            name={button.name}
            value={button.value}
            disabled={pending}
          >
            {pending ? "…" : button.label}
          </button>
        ))}
      </div>
      {state.status === "error" ? (
        <p className="auth-alert" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === "saved" ? (
        <p className="auth-note" role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function CreatePanel({ balance }: { balance: number }) {
  return (
    <section className="proposal-panel">
      <h3>Crea una partita</h3>
      <div className="create-game-grid">
        <div className="create-game-card">
          <span className={`game-motif motif-bet`} aria-hidden="true" />
          <span className="eyebrow">BET</span>
          <h3>Scommessa</h3>
          <p>Imposta le opzioni, la chiusura e lascia che il gruppo punti le Birre.</p>
          <ActionForm
            action={createBet}
            buttons={[{ label: "Crea la scommessa" }]}
          >
            <label className="field"><span>Domanda</span><input name="title" required minLength={3} maxLength={140} /></label>
            {[1, 2, 3, 4].map((slot) => (
              <label className="field" key={slot}>
                <span>Opzione {slot}{slot > 2 ? " (facoltativa)" : ""}</span>
                <input name={`option_${slot}`} required={slot <= 2} maxLength={80} />
              </label>
            ))}
            <label className="field">
              <span>Chiusura (ora di Zurigo)</span>
              <input name="closes_at" type="datetime-local" required />
            </label>
            <p className="daily-footnote">Entro sette giorni da adesso. Il tuo saldo: {formatBirre(balance)}.</p>
          </ActionForm>
        </div>

        <div className="create-game-card">
          <span className="game-motif motif-wheel" aria-hidden="true" />
          <span className="eyebrow">RUOTA</span>
          <h3>Estrazione</h3>
          <p>La posta viene trattenuta all’inizio e va a chi esce estratto.</p>
          <ActionForm action={createWheel} buttons={[{ label: "Crea la ruota" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <label className="field"><span>Premio in Birre (max 100, nuove Birre)</span><input name="prize" type="number" min="1" max="100" required /></label>
          </ActionForm>
        </div>

        <div className="create-game-card">
          <span className="game-motif motif-impostor" aria-hidden="true" />
          <span className="eyebrow">IMPOSTORE</span>
          <h3>Ruolo segreto</h3>
          <p>Almeno quattro giocatori. La discussione avviene fuori dall’app.</p>
          <ActionForm action={createImpostor} buttons={[{ label: "Crea la partita" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <label className="field"><span>Posta in Birre (max 100)</span><input name="prize" type="number" min="1" max="100" required /></label>
          </ActionForm>
        </div>
      </div>
    </section>
  );
}

function GameCard({ game, view }: { game: GameView; view: GamesView }) {
  const odds = view.odds[game.id] ?? [];
  const reveal = view.reveals[game.id];
  const finished = game.status === "finished";
  const cancelled = game.status === "cancelled" || game.status === "voided";
  const pendingInvite = game.myInvite === "pending";
  const participant = game.isCreator || game.myInvite === "accepted";
  const wheelParticipants = game.kind === "wheel"
    ? game.participantIds.map((id) => ({
        id,
        displayName: view.members.find((person) => person.id === id)?.displayName ?? "Ex membro",
      }))
    : [];

  return (
    <article className="game-card">
      <div className="game-card-head">
        <span className={`game-motif motif-${game.kind}`} aria-hidden="true" />
        <span className="eyebrow">
          {game.kind === "bet" ? "BET" : game.kind === "wheel" ? "RUOTA" : "IMPOSTORE"} ·{" "}
          {game.status.toUpperCase()}
        </span>
        <h3>{game.title}</h3>
        <p className="muted">
          {game.participants} partecipanti
          {game.prize !== null
            ? ` · ${game.kind === "wheel" ? "premio" : "posta"} ${formatBirre(game.prize)}`
            : ""}
          {game.kind === "impostor" && game.myRole
            ? ` · il tuo ruolo: ${game.myRole === "impostor" ? "impostore" : "membro"}`
            : ""}
        </p>
      </div>

      {pendingInvite ? (
        <div className="game-invite">
          <p>Sei stato invitato a questa partita.</p>
          <ActionForm
            action={respondToInvite}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[
              { label: "Accetta", value: "accept", name: "decision" },
              { label: "Rifiuta", value: "decline", name: "decision", outline: true },
            ]}
          />
        </div>
      ) : null}

      {game.isCreator && game.status === "inviting" ? (
        <div className="game-invite">
          <p className="muted">
            Seleziona chi invitare: la partita parte quando tutti accettano. Gli
            inviti scadono dopo 24 ore.
          </p>
          <div className="creator-play-form">
            <ActionForm
              action={setCreatorPlays}
              fields={[{ name: "game_id", value: game.id }]}
              buttons={[{ label: "Aggiorna partecipazione" }]}
            >
              <label className="checkbox-field">
                <input type="checkbox" name="plays" value="true" defaultChecked={game.creatorPlays} />
                <span>
                  <strong>Tu · organizzatore</strong>
                  <small>Tieni il segno di spunta per giocare anche tu.</small>
                </span>
              </label>
            </ActionForm>
          </div>
          <ActionForm
            action={inviteToGame}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[{ label: "Invita selezionati" }]}
          >
            {view.members
              .filter((member) => member.id !== view.viewerId)
              .map((member) => (
                <label className="checkbox-field" key={member.id}>
                  <input type="checkbox" name="user_id" value={member.id} />
                  <span>{member.displayName}</span>
                </label>
              ))}
          </ActionForm>
          <ActionForm
            action={startGame}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[{ label: "Avvia la partita" }]}
          />
          <ConfirmAction
            action={cancelGame}
            initial={INITIAL}
            label="Annulla"
            confirmLabel="Annulla la partita"
            description={
              game.kind === "wheel"
                ? "Annullare la partita? Nessuna Birre è stata messa in palio."
                : "Annullare la partita? Tutte le puntate e la posta verranno restituite ai membri."
            }
            fields={{ game_id: game.id }}
          />
        </div>
      ) : null}

      {game.kind === "bet" && game.status === "active" && participant ? (
        <div className="game-invite">
          <p className="muted">
            Punta le tue Birre su un’opzione. Puoi cambiare puntata fino alla chiusura.
          </p>
          {odds.map((odd) => (
            <div className="bet-row" key={odd.optionIndex}>
              <span>{odd.label}</span>
              <small>{odd.bettors} puntate · {odd.share}%</small>
              <ActionForm
                action={placeBet}
                compact
                fields={[
                  { name: "game_id", value: game.id },
                  { name: "option", value: String(odd.optionIndex) },
                ]}
                buttons={[{ label: "Punta" }]}
              >
                <input name="stake" type="number" min="1" placeholder="Birre…" aria-label={`Birre da puntare su ${odd.label}`} required />
              </ActionForm>
            </div>
          ))}
          {game.myBet ? (
            <p className="daily-footnote">
              La tua puntata: {game.options[game.myBet.option]} · {formatBirre(game.myBet.stake)}
            </p>
          ) : null}
        </div>
      ) : null}

      {game.kind === "bet" && game.status === "active" && game.isCreator ? (
        <ActionForm
          action={closeBet}
          compact
          fields={[{ name: "game_id", value: game.id }]}
          buttons={[{ label: "Chiudi le puntate" }]}
        />
      ) : null}

      {game.kind === "bet" && game.status === "closed" && game.isCreator ? (
        <div className="game-invite">
          <p>Raggiunta la chiusura. Chi ha vinto, o rimborsa tutti.</p>
          <ActionForm
            action={recordOutcome}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[
              ...game.options.map((label, index) => ({
                label,
                value: String(index),
                name: "decision",
              })),
              { label: "Rimborsa tutti", value: "refund", name: "decision", outline: true },
            ]}
          />
          <p className="daily-footnote">Se non registri nulla entro 24 ore, tutti vengono rimborsati.</p>
        </div>
      ) : null}

      {game.kind === "wheel" && game.status === "active" ? (
        <WheelStage
          gameId={game.id}
          participants={wheelParticipants}
          winnerId={game.winnerId}
          isCreator={game.isCreator}
          active
          prize={game.prize ?? 0}
        />
      ) : null}

      {game.kind === "impostor" && game.status === "active" && participant ? (
        <div className="game-invite">
          <p className="muted">Vota chi pensi sia l’impostore. Il voto è segreto fino alla chiusura.</p>
          <ActionForm
            action={castVote}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[{ label: game.myVote ? "Cambia voto" : "Vota" }]}
          >
            <select name="target" required defaultValue={game.myVote ?? ""} aria-label="Scegli chi votare come impostore">
              <option value="" disabled>Scegli un giocatore</option>
              {view.members.map((member) => (
                <option key={member.id} value={member.id}>{member.displayName}</option>
              ))}
            </select>
          </ActionForm>
          {game.isCreator ? (
            <ActionForm
              action={closeImpostor}
              compact
              fields={[{ name: "game_id", value: game.id }]}
              buttons={[{ label: "Chiudi i voti e rivela" }]}
            />
          ) : null}
        </div>
      ) : null}

      {finished || cancelled ? (
        <div className="game-result">
          {game.kind === "bet" ? (
            <p>
              {game.refunded
                ? "Esito non valido o nessuna puntata vincente: tutte le puntate sono state rimborsate."
                : `Ha vinto: ${game.options[game.winningOption ?? 0] ?? "—"}`}
            </p>
          ) : null}
          {game.kind === "wheel" && finished ? (
            <WheelStage
              gameId={game.id}
              participants={wheelParticipants}
              winnerId={game.winnerId}
              isCreator={game.isCreator}
              active={false}
              prize={game.prize ?? 0}
            />
          ) : null}
          {reveal?.revealed ? (
            <div>
              <p>
                L’impostore era:{" "}
                {view.members.find((member) => member.id === reveal.impostorId)?.displayName ?? "—"}
              </p>
              <ul className="vote-list">
                {reveal.votes.map((vote) => (
                  <li key={vote.voter}>
                    {view.members.find((member) => member.id === vote.voter)?.displayName ?? "–"} →{" "}
                    {view.members.find((member) => member.id === vote.target)?.displayName ?? "–"}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {cancelled ? (
            <p>
              {game.kind === "wheel"
                ? "Partita annullata: nessuna Birre era stata messa in palio."
                : "Partita annullata: le Birre sono state restituite."}
            </p>
          ) : null}
        </div>
      ) : null}

      {!finished && !cancelled && !pendingInvite && game.isCreator ? (
        <ConfirmAction
          action={cancelGame}
          initial={INITIAL}
          label="Annulla"
          confirmLabel="Annulla la partita"
          description={
            game.kind === "wheel"
              ? "Annullare la partita? Nessuna Birre è stata messa in palio."
              : "Annullare la partita? Tutte le puntate e la posta verranno restituite ai membri."
          }
          fields={{ game_id: game.id }}
        />
      ) : null}
    </article>
  );
}

export function SpecialGames({ view }: { view: GamesView }) {
  const isClosed = (game: GameView) =>
    game.status === "finished" || game.status === "cancelled" || game.status === "voided";
  const invites = view.games.filter((game) => game.myInvite === "pending" && !isClosed(game));
  const active = view.games.filter(
    (game) =>
      !isClosed(game) &&
      (game.myInvite === "accepted" || game.isCreator || game.status !== "inviting"),
  );
  const past = view.games.filter(isClosed);

  return (
    <section className="play-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">QUANDO VUOI</span>
          <h2>Partite speciali</h2>
        </div>
        <span className="season-chip">{formatBirre(view.balance)}</span>
      </div>
      <p className="muted section-description">
        Crea una partita, invita chi vuoi e gioca con le Birre del gruppo.
      </p>

      {invites.length > 0 ? (
        <div className="game-group">
          <h3>Inviti per te</h3>
          <div className="game-grid">
            {invites.map((game) => <GameCard key={game.id} game={game} view={view} />)}
          </div>
        </div>
      ) : null}

      <div className="game-group">
        <h3>Partite in corso</h3>
        {active.length > 0 ? (
          <div className="game-grid">
            {active.map((game) => <GameCard key={game.id} game={game} view={view} />)}
          </div>
        ) : (
          <div className="empty-pool">
            <span>✦</span>
            <p>Nessuna partita in corso. Il gruppo sta fingendo di essere innocente.</p>
          </div>
        )}
      </div>

      {past.length > 0 ? (
        <div className="game-group">
          <h3>Risultati</h3>
          <div className="game-grid">
            {past.slice(0, 6).map((game) => <GameCard key={game.id} game={game} view={view} />)}
          </div>
        </div>
      ) : null}

      <div className="game-create-row">
        <Link className="button button-dark" href="/play/crea">
          Crea un gioco
        </Link>
      </div>
    </section>
  );
}

export function AdminGameVoidList({
  games,
}: {
  games: StartedGame[];
}) {
  return (
    <section className="panel admin-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">PARTITE</span>
          <h2>Partite avviate</h2>
        </div>
      </div>
      <p className="panel-subtitle">
        {games.length === 0
          ? "Nessuna partita avviata."
          : "Solo un amministratore può annullare una partita dopo l’inizio: tutto viene rimborsato."}
      </p>
      {games.length > 0 ? (
        <ul className="review-list">
          {games.map((game) => (
            <li className="review-item" key={game.id}>
              <div className="review-copy">
                <strong>{game.title}</strong>
                <small>{game.kind} · {game.status}</small>
              </div>
              <ConfirmAction
                action={voidGame}
                initial={INITIAL}
                label="Annulla e rimborsa"
                confirmLabel="Annulla la partita"
                description="Solo un amministratore può annullare una partita avviata. Tutte le puntate e la posta saranno restituite."
                fields={{ game_id: game.id }}
                className="button button-outline"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
