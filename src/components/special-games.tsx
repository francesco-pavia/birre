"use client";

import Link from "next/link";
import { useEffect, useActionState, useState, type ReactNode } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { ConfirmAction } from "@/components/confirm-action";
import { BetCreateForm } from "@/components/bet-create-form";
import { BirropolyActionForm } from "@/components/birropoly/action-form";
import { FormatMotif } from "@/components/format-motif";
import { WheelStage } from "@/components/wheel-stage";
import {
  cancelGame,
  castVote,
  closeBet,
  closeConfession,
  closeImpostor,
  closeSecretSanta,
  createConfession,
  createImpostor,
  createIntesaVincente,
  createSecretSanta,
  createWheel,
  placeBet,
  placeSantaGuess,
  recordOutcome,
  registerSantaAssignment,
  respondToInvite,
  startGame,
  submitConfessionGuess,
  submitIntesaResult,
  voidGame,
} from "@/lib/games/actions";
import { createBirropoly } from "@/lib/birropoly/actions";
import type {
  GameView,
  GamesView,
  IntesaReveal,
  IntesaState,
  StartedGame,
} from "@/lib/games/data";
import { formatBirre, formatSignedBirre } from "@/lib/scoring/format";
import { useBirreReward } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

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
  useActionSound(state);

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

function InviteePicker({
  members,
  viewerId,
}: {
  members: { id: string; displayName: string }[];
  viewerId: string;
}) {
  return (
    <div className="invitee-picker">
      <p className="eyebrow">GIOCATORI</p>
      <label className="checkbox-field">
        <input type="checkbox" name="plays" value="true" defaultChecked />
        <strong>Tu · organizzatore</strong>
      </label>
      {members
        .filter((member) => member.id !== viewerId)
        .map((member) => (
          <label className="checkbox-field" key={member.id}>
            <input type="checkbox" name="user_id" value={member.id} />
            <span>{member.displayName}</span>
          </label>
        ))}
    </div>
  );
}

export function CreatePanel({
  balance,
  members,
  viewerId,
}: {
  balance: number;
  members: { id: string; displayName: string }[];
  viewerId: string;
}) {
  return (
    <section className="proposal-panel">
      <h3>Crea una partita</h3>
      <p className="muted">
        Per le partite con inviti, scegli gli invitati mentre crei la partita:
        riceveranno l’invito subito e dovranno accettarlo prima dell’inizio. Il
        Confessionale è pubblico fin da subito.
      </p>
      <div className="create-game-grid">
        <details className="create-game-card">
          <summary>
            <FormatMotif kind="bet" variant="game" />
            <span className="create-game-label">
              <strong>Bet</strong>
              <small>Imposta le opzioni, la chiusura e lascia che il gruppo punti le Birre.</small>
            </span>
          </summary>
          <BetCreateForm balance={balance}>
            <InviteePicker members={members} viewerId={viewerId} />
          </BetCreateForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="birropoly" variant="game" />
            <span className="create-game-label">
              <strong>Birropoly</strong>
              <small>Il tabellone delle proprietà: compra, costruisci Tavoli e riscuoti affitti in Salsicce.</small>
            </span>
          </summary>
          <BirropolyActionForm action={createBirropoly} buttons={[{ label: "Crea la partita" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} defaultValue="Birropoly" /></label>
            <div className="birro-choice-row">
              <label className="checkbox-field">
                <input type="radio" name="mode" value="individual" defaultChecked />
                <strong>Individuale</strong>
              </label>
              <label className="checkbox-field">
                <input type="radio" name="mode" value="teams" />
                <strong>Squadre</strong>
              </label>
            </div>
            <InviteePicker members={members} viewerId={viewerId} />
            <div className="birro-settings-grid">
              <label className="field"><span>🌭 per 1 🍺</span><input name="conversion_rate" type="number" min={10} step={10} defaultValue={100} /></label>
              <label className="field"><span>Tempo di voto (secondi)</span><input name="vote_seconds" type="number" min={5} max={300} step={5} defaultValue={30} /></label>
              <label className="field"><span>Durata turno (secondi)</span><input name="turn_seconds" type="number" min={15} max={600} step={15} defaultValue={90} /></label>
            </div>
          </BirropolyActionForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="birrevision" variant="game" />
            <span className="create-game-label">
              <strong>Birrevision</strong>
              <small>Indovina la canzone: tutti ascoltano lo stesso brano e rispondono in tempo reale.</small>
            </span>
          </summary>
          <div className="birre-up-create-body">
            <p className="daily-footnote">Crea una stanza, scegli le categorie e condividi il codice con gli amici.</p>
            <Link className="button" href="/play/birrevision">
              Apri Birrevision →
            </Link>
          </div>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="birre_up" variant="game" />
            <span className="create-game-label">
              <span className="create-game-title-row">
                <strong>Birre Up!</strong>
                <span className="bu-wip-pill">In lavorazione</span>
              </span>
              <small>Scala i tetti del GLATTBRONX in 3D, raccogli salsicce e supera il tuo record.</small>
            </span>
          </summary>
          <div className="birre-up-create-body">
            <p className="daily-footnote">
              La corsa Solo è pronta. La Gara con stanza, codice e countdown arriva nella prossima fase.
            </p>
            <Link className="button" href="/play/birre-up">
              Apri Birre Up!
            </Link>
          </div>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="wheel" variant="game" />
            <span className="create-game-label">
              <strong>Ruota</strong>
              <small>Il premio è in nuove Birre e va a chi esce estratto.</small>
            </span>
          </summary>
          <ActionForm action={createWheel} buttons={[{ label: "Crea la ruota" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <label className="field"><span>Premio in Birre (max 100, nuove Birre)</span><input name="prize" type="number" min="1" max="100" required /></label>
            <InviteePicker members={members} viewerId={viewerId} />
          </ActionForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="impostor" variant="game" />
            <span className="create-game-label">
              <strong>Impostore</strong>
              <small>Almeno quattro giocatori. La discussione avviene fuori dall’app.</small>
            </span>
          </summary>
          <ActionForm action={createImpostor} buttons={[{ label: "Crea la partita" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <label className="field"><span>Posta in Birre (max 100)</span><input name="prize" type="number" min="1" max="100" required /></label>
            <InviteePicker members={members} viewerId={viewerId} />
          </ActionForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="secret_santa" variant="game" />
            <span className="create-game-label">
              <strong>Babbo Natale segreto</strong>
              <small>Il sorteggio è già fatto: ognuno registra il proprio destinatario e chi indovina riceve 50 nuove Birre.</small>
            </span>
          </summary>
          <ActionForm action={createSecretSanta} buttons={[{ label: "Crea la partita" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <InviteePicker members={members} viewerId={viewerId} />
          </ActionForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="intesa_vincente" variant="game" />
            <span className="create-game-label">
              <strong>Intesa vincente</strong>
              <small>Almeno tre giocatori: a turno uno indovina e gli altri descrivono.</small>
            </span>
          </summary>
          <ActionForm action={createIntesaVincente} buttons={[{ label: "Crea la partita" }]}>
            <label className="field"><span>Nome della partita</span><input name="title" required minLength={3} maxLength={140} /></label>
            <label className="field"><span>Premio in Birre (max 100, nuove Birre)</span><input name="prize" type="number" min="1" max="100" required /></label>
            <InviteePicker members={members} viewerId={viewerId} />
          </ActionForm>
        </details>

        <details className="create-game-card">
          <summary>
            <FormatMotif kind="confessionale" variant="game" />
            <span className="create-game-label">
              <strong>Confessionale degli Ubriachi</strong>
              <small>Pubblichi in anonimo e gli altri hanno un solo tentativo per indovinare. Chi indovina prende 25 🍺.</small>
            </span>
          </summary>
          <ActionForm action={createConfession} buttons={[{ label: "Pubblica la confessione" }]}>
            <label className="field">
              <span>La tua confessione</span>
              <textarea name="text" rows={4} required minLength={3} maxLength={500} placeholder="Confessati pure, nessuno saprà chi sei…" />
            </label>
            <p className="daily-footnote">
              Si pubblica subito ed è aperta a tutti i membri. Si chiude automaticamente dopo sette giorni; puoi chiuderla prima.
            </p>
          </ActionForm>
        </details>
      </div>
    </section>
  );
}

const INTESA_OUTCOMES: Record<string, string> = {
  correct: "Indovinato",
  wrong: "Sbagliato",
  pass: "Passo",
  timeout: "Tempo scaduto",
};

const STATUS_LABELS: Record<string, string> = {
  inviting: "IN ATTESA",
  active: "IN CORSO",
  closed: "CHIUSO",
  cancelled: "ANNULLATO",
  voided: "ANNULLATO",
};

function memberName(view: GamesView, id: string | null): string {
  return id ? (view.members.find((person) => person.id === id)?.displayName ?? "Ex membro") : "—";
}

function IntesaStage({
  game,
  state,
  view,
}: {
  game: GameView;
  state: IntesaState;
  view: GamesView;
}) {
  const endsAt = state.roundEndsAt;
  const [clock, setClock] = useState<{ endsAt: string | null; remaining: number | null }>({
    endsAt: null,
    remaining: null,
  });

  useEffect(() => {
    if (!endsAt) return;
    const update = () =>
      setClock({
        endsAt,
        remaining: Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000)),
      });
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [endsAt]);

  const remaining = clock.endsAt === endsAt ? clock.remaining : null;

  const isPlayer = game.participantIds.includes(view.viewerId);
  const scores = Object.entries(state.scores).sort((a, b) => b[1] - a[1]);

  return (
    <div className="game-invite intesa-stage">
      <p className="muted">
        Turno {state.currentRound} di {state.totalRounds} · indovina {memberName(view, state.guesserId)}
      </p>
      <div className="intesa-timer" role="timer" aria-label="Secondi rimasti">
        {remaining === null ? "—" : `${remaining}s`}
      </div>
      {!isPlayer ? (
        <p className="muted">Non partecipi a questa partita: puoi seguire il punteggio.</p>
      ) : state.amIGuesser ? (
        <>
          <p>Indovina la parola che gli altri ti descrivono.</p>
          <ActionForm
            action={submitIntesaResult}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[
              { label: "Indovinato · +1", value: "correct", name: "outcome" },
              { label: "Sbagliato · -1", value: "wrong", name: "outcome", outline: true },
              { label: "Passo · 0", value: "pass", name: "outcome", outline: true },
            ]}
          />
        </>
      ) : (
        <div className="intesa-word-block">
          <p className="eyebrow">PAROLA DA DESCRIVERE</p>
          <p className="intesa-word">{state.word ?? "—"}</p>
          <p className="muted">
            Non mostrarla a chi indovina. Usa frasi complete, una parola alla volta.
          </p>
        </div>
      )}
      <ol className="intesa-scores">
        {scores.map(([id, score]) => (
          <li key={id}>
            <span>{memberName(view, id)}</span>
            <strong>{score} pt</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

function IntesaResults({ reveal, view }: { reveal: IntesaReveal; view: GamesView }) {
  const scores = Object.entries(reveal.scores).sort((a, b) => b[1] - a[1]);
  const winners = reveal.winners.map((id) => memberName(view, id)).join(", ");

  return (
    <>
      <p className="muted">
        Premio {formatBirre(reveal.prize)} · vincitori: {winners || "—"}
      </p>
      <ol className="intesa-scores">
        {scores.map(([id, score]) => (
          <li key={id}>
            <span>{memberName(view, id)}</span>
            <strong>{score} pt</strong>
          </li>
        ))}
      </ol>
      <details>
        <summary>Parole e risultati</summary>
        <ul className="intesa-rounds">
          {reveal.rounds.map((round) => (
            <li key={round.round}>
              <span>
                {round.round}. {round.word}
              </span>
              <small>
                {memberName(view, round.guesser)} · {INTESA_OUTCOMES[round.outcome] ?? round.outcome} ·{" "}
                {round.points > 0 ? `+${round.points}` : round.points} pt
              </small>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

function GameCard({
  game,
  view,
  variant,
}: {
  game: GameView;
  view: GamesView;
  variant: "live" | "invite" | "result";
}) {
  const odds = view.odds[game.id] ?? [];
  const reveal = view.reveals[game.id];
  const santaReveal = view.santaReveals[game.id];
  const intesaState = view.intesaStates[game.id];
  const intesaReveal = view.intesaReveals[game.id];
  const finished = game.status === "finished";
  const cancelled = game.status === "cancelled" || game.status === "voided";
  const pendingInvite = game.myInvite === "pending";
  const participant = game.isCreator || game.myInvite === "accepted";
  const santaPlayer = game.participantIds.includes(view.viewerId);
  useBirreReward(
    game.kind === "wheel" && game.winnerId === view.viewerId ? (game.prize ?? 0) : 0,
    "wheel_prize",
  );
  useBirreReward(
    santaReveal?.revealed && santaReveal.winners.includes(view.viewerId)
      ? santaReveal.prize
      : 0,
    "secret_santa_prize",
  );
  useBirreReward(intesaReveal?.payouts[view.viewerId] ?? 0, "intesa_vincente_prize");
  useBirreReward(
    game.kind === "confessionale" && game.confessionGuessCorrect ? 25 : 0,
    "confessionale_prize",
  );
  // Escrowed stakes are negative balances: a larger stake is a loss, a smaller
  // one returns Birre. Negating the stake makes the shared hook handle both.
  useBirreReward(game.myBet ? -game.myBet.stake : 0, "bet_refund", "bet_stake");
  useBirreReward(
    game.kind === "impostor" &&
      game.isCreator &&
      game.status !== "inviting" &&
      game.status !== "cancelled" &&
      game.status !== "voided"
      ? -(game.prize ?? 0)
      : 0,
    "impostor_refund",
    "impostor_reserve",
  );
  const displayName = (id: string | null) =>
    id ? (view.members.find((person) => person.id === id)?.displayName ?? "Ex membro") : "—";
  const wheelParticipants = game.kind === "wheel"
    ? game.participantIds.map((id) => ({
        id,
        displayName: view.members.find((person) => person.id === id)?.displayName ?? "Ex membro",
      }))
    : [];

  if (game.kind === "birropoly") {
    return (
      <article className={`game-card game-card--${variant}`}>
        <div className="game-card-head">
          <FormatMotif kind="birropoly" variant="game" />
          <span className="eyebrow">
            BIRROPOLY{game.status !== "finished" ? ` · ${STATUS_LABELS[game.status] ?? game.status.toUpperCase()}` : ""}
          </span>
          <h3>{game.title}</h3>
          <p className="muted">{game.participants} partecipanti · Salsicce 🌭</p>
        </div>
        <div className="game-invite">
          <Link className="text-link" href={`/play/birropoly/${game.id}`}>
            Apri Birropoly →
          </Link>
        </div>
      </article>
    );
  }

  return (
    <article className={`game-card game-card--${variant}`}>
      <div className="game-card-head">
        <FormatMotif kind={game.kind} variant="game" />
        <span className="eyebrow">
          {game.kind === "bet"
            ? "BET"
            : game.kind === "wheel"
              ? "RUOTA"
              : game.kind === "impostor"
                ? "IMPOSTORE"
                : game.kind === "secret_santa"
                  ? "BABBO NATALE"
                  : game.kind === "intesa_vincente"
                    ? "INTESA VINCENTE"
                    : "CONFESSIONALE"}
          {game.status !== "finished"
            ? ` · ${STATUS_LABELS[game.status] ?? game.status.toUpperCase()}`
            : ""}
        </span>
        <h3>{game.title}</h3>
        <p className="muted">
          {game.kind === "confessionale" ? "Una confessione anonima" : `${game.participants} partecipanti`}
          {game.prize !== null
            ? game.kind === "secret_santa"
              ? ` · ${formatBirre(game.prize)} a chi indovina`
              : ` · ${game.kind === "wheel" || game.kind === "intesa_vincente" ? "premio" : "posta"} ${formatBirre(game.prize)}`
            : ""}
          {game.kind === "impostor" && game.myRole
            ? ` · il tuo ruolo: ${game.myRole === "impostor" ? "impostore" : "membro"}`
            : ""}
          {game.kind === "secret_santa" && game.myAssignment
            ? ` · regali a: ${view.members.find((person) => person.id === game.myAssignment)?.displayName ?? "—"}`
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
            Gli invitati devono accettare prima che la partita inizi. Gli inviti
            scadono dopo 24 ore.
          </p>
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
              game.kind === "wheel" ||
              game.kind === "secret_santa" ||
              game.kind === "intesa_vincente"
                ? "Annullare la partita? Nessuna Birra è stata messa in palio."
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
        <div className="game-invite">
          <p className="muted">
            Le puntate chiudono il{" "}
            {game.closesAt
              ? new Intl.DateTimeFormat("it-IT", {
                  dateStyle: "short",
                  timeStyle: "short",
                  timeZone: "Europe/Zurich",
                }).format(new Date(game.closesAt))
              : "—"}{" "}
            (ora di Zurigo).
          </p>
          <ActionForm
            action={closeBet}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[{ label: "Chiudi le puntate" }]}
          />
        </div>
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

      {game.kind === "secret_santa" && game.status === "active" && santaPlayer && !game.santaAssignmentsReady ? (
        <div className="game-invite">
          <p className="muted">
            Registra a chi devi fare il regalo, come indicato dal sorteggio. Lo vedi solo tu e puoi correggerlo finché non hanno registrato tutti ({game.santaRegistered}/{game.participants}).
          </p>
          <ActionForm
            action={registerSantaAssignment}
            compact
            fields={[{ name: "game_id", value: game.id }]}
            buttons={[{ label: game.myAssignment ? "Cambia destinatario" : "Registra destinatario" }]}
          >
            <select name="recipient" required defaultValue={game.myAssignment ?? ""} aria-label="Scegli a chi regali">
              <option value="" disabled>Scegli un giocatore</option>
              {view.members
                .filter((person) => game.participantIds.includes(person.id) && person.id !== view.viewerId)
                .map((person) => (
                  <option key={person.id} value={person.id}>{person.displayName}</option>
                ))}
            </select>
          </ActionForm>
        </div>
      ) : null}

      {game.kind === "secret_santa" && game.status === "active" && (santaPlayer || game.isCreator) && game.santaAssignmentsReady ? (
        <div className="game-invite">
          {santaPlayer ? (
            <>
              <p className="muted">Chi pensi ti abbia fatto il regalo? L’indovinello è segreto fino alla rivelazione.</p>
              <ActionForm
                action={placeSantaGuess}
                compact
                fields={[{ name: "game_id", value: game.id }]}
                buttons={[{ label: game.myGuess ? "Cambia indovinello" : "Indovina" }]}
              >
                <select name="target" required defaultValue={game.myGuess ?? ""} aria-label="Scegli chi ti ha fatto il regalo">
                  <option value="" disabled>Scegli un giocatore</option>
                  {view.members
                    .filter((person) => game.participantIds.includes(person.id) && person.id !== view.viewerId)
                    .map((person) => (
                      <option key={person.id} value={person.id}>{person.displayName}</option>
                    ))}
                </select>
              </ActionForm>
              {game.myGuess ? (
                <p className="daily-footnote">
                  Il tuo indovinello: {view.members.find((person) => person.id === game.myGuess)?.displayName ?? "—"}
                </p>
              ) : null}
            </>
          ) : null}
          {game.isCreator ? (
            <ConfirmAction
              action={closeSecretSanta}
              initial={INITIAL}
              label="Concludi e rivela"
              confirmLabel="Concludi e rivela"
              description="Concludere la partita? I risultati diventeranno visibili e chi ha indovinato riceverà 50 nuove Birre."
              fields={{ game_id: game.id }}
              className="text-link"
            />
          ) : null}
        </div>
      ) : null}

      {game.kind === "intesa_vincente" && game.status === "active" && intesaState ? (
        <IntesaStage game={game} state={intesaState} view={view} />
      ) : null}

      {game.kind === "confessionale" && game.status === "active" ? (
        <div className="game-invite">
          <blockquote className="confession-text">{game.confessionText}</blockquote>
          {game.isCreator ? (
            <>
              <p className="muted">
                La tua confessione è anonima. Chiude il{" "}
                {game.closesAt
                  ? new Intl.DateTimeFormat("it-IT", {
                      dateStyle: "short",
                      timeStyle: "short",
                      timeZone: "Europe/Zurich",
                    }).format(new Date(game.closesAt))
                  : "—"}{" "}
                (ora di Zurigo). Puoi chiuderla prima.
              </p>
              {game.confessionAttempts > 0 ? (
                <p className="daily-footnote">
                  Tentativi: {game.confessionAttempts} · hanno indovinato:{" "}
                  {game.confessionWinners.length > 0
                    ? game.confessionWinners.map(displayName).join(", ")
                    : "nessuno"}
                </p>
              ) : null}
              <ConfirmAction
                action={closeConfession}
                initial={INITIAL}
                label="Chiudi la confessione"
                confirmLabel="Chiudi la confessione"
                description="Chiudere la confessione? Nessun nuovo tentativo sarà possibile."
                fields={{ game_id: game.id }}
              />
            </>
          ) : game.confessionGuessCorrect ? (
            <p>
              <strong>Hai indovinato!</strong> L’autore era {displayName(game.confessionAuthorId)} · +25 🍺.
            </p>
          ) : game.myGuess ? (
            <p className="muted">
              Il tuo tentativo: {displayName(game.myGuess)}. Era sbagliato: l’autore resta segreto.
            </p>
          ) : (
            <>
              <p className="muted">
                Hai un solo tentativo. Chi pensi abbia scritto questa confessione?
              </p>
              <ActionForm
                action={submitConfessionGuess}
                compact
                fields={[{ name: "game_id", value: game.id }]}
                buttons={[{ label: "Indovina" }]}
              >
                <select name="target" required aria-label="Scegli l’autore della confessione">
                  <option value="" disabled>Scegli un membro</option>
                  {view.members
                    .filter((person) => person.id !== view.viewerId)
                    .map((person) => (
                      <option key={person.id} value={person.id}>{person.displayName}</option>
                    ))}
                </select>
              </ActionForm>
            </>
          )}
        </div>
      ) : null}

      {finished || cancelled ? (
        <details className="game-result">
          <summary>Risultato</summary>
          {game.kind === "bet" && !cancelled ? (
            <p>
              {game.refunded || game.winningOption === null
                ? "Nessuna puntata vincente: tutte le puntate sono state rimborsate."
                : `Ha vinto: ${game.options[game.winningOption] ?? "—"}`}
            </p>
          ) : null}
          {game.kind === "bet" && game.myBet ? (
            <>
              <p>
                La tua puntata: {game.options[game.myBet.option] ?? "—"} ·{" "}
                {formatBirre(game.myBet.stake)}
              </p>
              <p className="muted">
                Il tuo bilancio in questa partita: {formatSignedBirre(game.myNet)}
              </p>
            </>
          ) : null}
          {game.kind === "wheel" && finished ? (
            <p>
              Ha vinto {view.members.find((person) => person.id === game.winnerId)?.displayName ?? "—"} ·{" "}
              {game.prize ?? 0} 🍺 nuove
            </p>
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
          {game.kind === "secret_santa" && santaReveal?.revealed ? (
            <div>
              <p>Chi ha fatto il regalo a chi:</p>
              <ul className="vote-list">
                {santaReveal.assignments.map((pair) => (
                  <li key={pair.giver}>
                    {displayName(pair.giver)} → {displayName(pair.recipient)}
                  </li>
                ))}
              </ul>
              <p>Indovinelli:</p>
              <ul className="vote-list">
                {santaReveal.guesses.map((guess) => (
                  <li key={guess.guesser}>
                    {displayName(guess.guesser)} → {displayName(guess.target)}
                    {guess.correct ? ` · esatto, +${santaReveal.prize} 🍺` : " · sbagliato"}
                  </li>
                ))}
              </ul>
              {santaReveal.winners.length > 0 ? (
                <p>Hanno indovinato: {santaReveal.winners.map(displayName).join(", ")}.</p>
              ) : (
                <p>Nessuno ha indovinato: nessuna Birra assegnata.</p>
              )}
            </div>
          ) : null}
          {game.kind === "intesa_vincente" && intesaReveal?.revealed ? (
            <IntesaResults reveal={intesaReveal} view={view} />
          ) : null}
          {game.kind === "confessionale" ? (
            <div>
              <blockquote className="confession-text">{game.confessionText}</blockquote>
              {game.confessionGuessCorrect ? (
                <p>
                  Hai indovinato: l’autore era {displayName(game.confessionAuthorId)} · +25 🍺.
                </p>
              ) : game.isCreator ? (
                <p>
                  Hanno indovinato:{" "}
                  {game.confessionWinners.length > 0
                    ? game.confessionWinners.map(displayName).join(", ")
                    : "nessuno"}{" "}
                  · {game.confessionAttempts} tentativi totali.
                </p>
              ) : (
                <p>
                  {game.myGuess
                    ? `Il tuo tentativo è stato: ${displayName(game.myGuess)}. `
                    : "Non hai fatto un tentativo. "}
                  L’autore resta segreto.
                </p>
              )}
            </div>
          ) : null}
          {cancelled ? (
            <p>
              {game.kind === "wheel" || game.kind === "secret_santa" || game.kind === "intesa_vincente"
                ? "Partita annullata: nessuna Birra era stata messa in palio."
                : "Partita annullata: le Birre sono state restituite."}
            </p>
          ) : null}
        </details>
      ) : null}

      {!finished && !cancelled && game.status !== "inviting" && game.isCreator && game.kind !== "confessionale" ? (
        <ConfirmAction
          action={cancelGame}
          initial={INITIAL}
          label="Annulla"
          confirmLabel="Annulla la partita"
          description={
            game.kind === "wheel" ||
            game.kind === "secret_santa" ||
            game.kind === "intesa_vincente"
              ? "Annullare la partita? Nessuna Birra è stata messa in palio."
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
      <p className="muted section-description">
        Crea una partita, invita chi vuoi e gioca con le Birre del gruppo.
      </p>
      <div className="game-counts" aria-label="Panoramica delle partite">
        <span><strong>{invites.length}</strong> inviti in attesa</span>
        <span><strong>{active.length}</strong> in corso</span>
        <span><strong>{past.length}</strong> concluse</span>
      </div>

      <div className="game-group">
        <h3>Partite in corso</h3>
        {active.length > 0 ? (
          <div className="game-grid">
            {active.map((game) => (
              <GameCard key={game.id} game={game} view={view} variant="live" />
            ))}
          </div>
        ) : (
          <div className="empty-pool">
            <span aria-hidden="true">✦</span>
            <p>Nessuna partita in corso. Creane una o attendi un invito.</p>
          </div>
        )}
      </div>

      {invites.length > 0 ? (
        <div className="game-group">
          <h3>
            Inviti per te <span className="panel-badge">{invites.length}</span>
          </h3>
          <div className="game-grid">
            {invites.map((game) => (
              <GameCard key={game.id} game={game} view={view} variant="invite" />
            ))}
          </div>
        </div>
      ) : null}

      <CreatePanel
        balance={view.balance}
        members={view.members}
        viewerId={view.viewerId}
      />

      {past.length > 0 ? (
        <div className="game-group">
          <h3>Partite concluse</h3>
          <div className="game-grid">
            {past.slice(0, 5).map((game) => (
              <GameCard key={game.id} game={game} view={view} variant="result" />
            ))}
          </div>
        </div>
      ) : null}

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
