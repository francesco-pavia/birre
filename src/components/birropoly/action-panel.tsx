"use client";

import { useState, type ComponentProps } from "react";

import { BirropolyActionForm } from "@/components/birropoly/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  closeAuction,
  concludeBirropoly,
  declareBankruptcy,
  jailDecision,
  pauseBirropoly,
  placeBid,
  proposeTrade,
  respondTrade,
  resolveCard,
  respondBirropolyInvite,
  resumeBirropoly,
  rollDice,
  teamDecide,
  teamVote,
  transferHost,
} from "@/lib/birropoly/actions";
import { cancelGame } from "@/lib/games/actions";
import { formatSalsicce, myBalance, newKey, spaceAt } from "@/lib/birropoly/config";
import {
  BIRROPOLY_INITIAL_STATE,
  type BirropolyActionState,
  type BirropolyState,
} from "@/lib/birropoly/types";

const CANCEL_INITIAL: { status: "idle"; message?: string } = { status: "idle" };

function PanelForm({ onResolved, ...props }: ComponentProps<typeof BirropolyActionForm>) {
  return <BirropolyActionForm {...props} onResolved={onResolved} />;
}

export function ActionPanel({
  state,
  onShowProperty,
  onResolved,
  onRollStart,
}: {
  state: BirropolyState;
  onShowProperty: (index: number) => void;
  onResolved?: (result: BirropolyActionState) => void;
  onRollStart?: () => void;
}) {
  const [bid, setBid] = useState("");
  const [tradeTo, setTradeTo] = useState("");
  const [offerMoney, setOfferMoney] = useState("0");
  const [offerSpaces, setOfferSpaces] = useState("");
  const [requestMoney, setRequestMoney] = useState("0");
  const [requestSpaces, setRequestSpaces] = useState("");

  const viewer = state.viewer;
  const current = state.players.find((player) => player.userId === state.turnUserId);
  const offeredSpace = spaceAt(state, state.pendingSpace);
  const card = state.cards.find((item) => item.id === state.pendingCardId);
  const opponents = state.players.filter((player) => player.userId !== viewer?.userId && !player.bankrupt);

  return (
    <section className="birro-action-panel" aria-label="Azioni di gioco">
      <div className="birro-turn-head">
        <p className="eyebrow">TURNO</p>
        <h2>{current ? current.displayName : "In attesa"}</h2>
        <p className="birro-balance">{formatSalsicce(myBalance(state))}</p>
        {state.mode === "teams" && viewer?.team ? (
          <p className="birro-note">Cassa condivisa · Squadra {viewer.team === "birre" ? "Birre" : "Salsicce"}</p>
        ) : null}
      </div>

      {viewer?.bankrupt ? (
        <p className="birro-note danger-text">Sei fallito. Puoi ancora osservare la partita.</p>
      ) : null}

      {state.phase === "active" && state.isMyTurn && !viewer?.bankrupt ? (
        (viewer?.jailRolls ?? 0) > 0 ? (
          <div className="birro-action-block">
            <p className="birro-prompt">Sei al Centro di Disintossicazione. Tira i dadi per uscire con un doppio.</p>
            <div className="birro-choice-row">
              {(viewer?.jailCards ?? 0) > 0 ? (
                <PanelForm onResolved={onResolved}
                  action={jailDecision}
                  gameId={state.id}
                  fields={[{ name: "choice", value: "card" }]}
                  buttons={[{ label: "Usa carta di uscita", outline: true }]}
                  compact
                />
              ) : null}
              <PanelForm onResolved={onResolved}
                action={jailDecision}
                gameId={state.id}
                fields={[{ name: "choice", value: "pay" }]}
                buttons={[{ label: "Paga 50 🌭", outline: true }]}
                compact
              />
              <PanelForm onResolved={onResolved}
                action={rollDice}
                gameId={state.id}
                buttons={[{ label: "Tenta il doppio" }]}
                onStart={onRollStart}
                compact
              />
            </div>
          </div>
        ) : (
          <div className="birro-action-block">
            <p className="birro-prompt">Lancia i due dadi per muoverti.</p>
            <PanelForm onResolved={onResolved} action={rollDice} gameId={state.id} buttons={[{ label: "🎲 Lancia i dadi" }]} onStart={onRollStart} compact />
          </div>
        )
      ) : null}

      {state.phase === "awaiting_purchase" && state.isMyTurn && offeredSpace ? (
        <div className="birro-action-block">
          <p className="birro-prompt">
            Vuoi comprare <strong>{offeredSpace.nameIt}</strong> per {formatSalsicce(offeredSpace.price ?? 0)}?
          </p>
          <button type="button" className="text-link" onClick={() => onShowProperty(offeredSpace.spaceIndex)}>
            Apri la carta immobile →
          </button>
        </div>
      ) : null}

      {state.phase === "awaiting_team_vote" ? (
        <div className="birro-action-block">
          <p className="birro-prompt">
            La squadra vota se acquistare <strong>{offeredSpace?.nameIt ?? "l’immobile"}</strong>.
          </p>
          <p className="birro-note">Voti: {state.votes.filter((vote) => vote.approve).length} favorevoli · {state.votes.filter((vote) => !vote.approve).length} contrari</p>
          <div className="birro-choice-row">
            <PanelForm onResolved={onResolved}
              action={teamVote}
              gameId={state.id}
              fields={[{ name: "decision", value: "approve" }]}
              buttons={[{ label: "Sì, compra" }]}
              compact
            />
            <PanelForm onResolved={onResolved}
              action={teamVote}
              gameId={state.id}
              fields={[{ name: "decision", value: "decline" }]}
              buttons={[{ label: "No, asta", outline: true }]}
              compact
            />
          </div>
          {state.isMyTurn ? (
            <div className="birro-choice-row">
              <PanelForm onResolved={onResolved}
                action={teamDecide}
                gameId={state.id}
                fields={[{ name: "decision", value: "approve" }]}
                buttons={[{ label: "Decidi: compra", outline: true }]}
                compact
              />
              <PanelForm onResolved={onResolved}
                action={teamDecide}
                gameId={state.id}
                fields={[{ name: "decision", value: "decline" }]}
                buttons={[{ label: "Decidi: asta", outline: true }]}
                compact
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {state.phase === "auction" && state.auction ? (
        <div className="birro-action-block">
          <p className="birro-prompt">
            Asta in corso: <strong>{spaceAt(state, state.auction.spaceIndex)?.nameIt}</strong>. Offerta attuale{" "}
            {formatSalsicce(state.auction.currentBid)}.
          </p>
          <div className="birro-bid-form">
            <label className="field">
              <span>La tua offerta</span>
              <input
                type="number"
                min={state.auction.currentBid + 1}
                step="1"
                value={bid}
                onChange={(event) => setBid(event.target.value)}
              />
            </label>
            <PanelForm onResolved={onResolved}
              action={placeBid}
              gameId={state.id}
              fields={[
                { name: "auction_id", value: state.auction.id },
                { name: "amount", value: bid || String(state.auction.currentBid + 1) },
              ]}
              buttons={[{ label: "Offri" }]}
              compact
            />
          </div>
          <PanelForm onResolved={onResolved}
            action={closeAuction}
            gameId={state.id}
            buttons={[{ label: "Chiudi l’asta", outline: true }]}
            compact
          />
        </div>
      ) : null}

      {state.phase === "resolving_card" && card ? (
        <div className="birro-action-block birro-card-reveal">
          <p className="eyebrow">{card.deck === "serata" ? "SERATA IMPREVISTA" : "CASSA COMUNE"}</p>
          <p className="birro-prompt">{card.textIt}</p>
          {state.isMyTurn ? (
            <PanelForm onResolved={onResolved} action={resolveCard} gameId={state.id} buttons={[{ label: "Applica effetto" }]} sound="achievement" compact />
          ) : (
            <p className="birro-note">Il giocatore di turno applica l’effetto.</p>
          )}
        </div>
      ) : null}

      {state.gameStatus === "inviting" ? (
        <div className="birro-action-block">
          <p className="birro-prompt">Sei stato invitato a questa partita.</p>
          <div className="birro-choice-row">
            <PanelForm onResolved={onResolved}
              action={respondBirropolyInvite}
              gameId={state.id}
              fields={[{ name: "decision", value: "accept" }]}
              buttons={[{ label: "Accetta" }]}
              compact
            />
            <PanelForm onResolved={onResolved}
              action={respondBirropolyInvite}
              gameId={state.id}
              fields={[{ name: "decision", value: "decline" }]}
              buttons={[{ label: "Rifiuta", outline: true }]}
              compact
            />
          </div>
        </div>
      ) : null}

      {state.phase === "active" && !viewer?.bankrupt ? (
        <details className="birro-details">
          <summary>Proponi uno scambio</summary>
          <div className="birro-bid-form">
            <label className="field">
              <span>A chi</span>
              <select value={tradeTo} onChange={(event) => setTradeTo(event.target.value)}>
                <option value="">Scegli un avversario</option>
                {opponents.map((player) => (
                  <option key={player.userId} value={player.userId}>
                    {player.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Offri Salsicce</span>
              <input type="number" min="0" value={offerMoney} onChange={(event) => setOfferMoney(event.target.value)} />
            </label>
            <label className="field">
              <span>Offri immobili (indici)</span>
              <input value={offerSpaces} onChange={(event) => setOfferSpaces(event.target.value)} placeholder="1,3" />
            </label>
            <label className="field">
              <span>Richiedi Salsicce</span>
              <input type="number" min="0" value={requestMoney} onChange={(event) => setRequestMoney(event.target.value)} />
            </label>
            <label className="field">
              <span>Richiedi immobili (indici)</span>
              <input value={requestSpaces} onChange={(event) => setRequestSpaces(event.target.value)} placeholder="11,13" />
            </label>
            <PanelForm onResolved={onResolved}
              action={proposeTrade}
              gameId={state.id}
              fields={[
                { name: "to_user_id", value: tradeTo },
                { name: "offer_money", value: offerMoney },
                { name: "offer_spaces", value: offerSpaces },
                { name: "request_money", value: requestMoney },
                { name: "request_spaces", value: requestSpaces },
              ]}
              buttons={[{ label: "Proponi scambio", outline: true }]}
              compact
            />
          </div>
        </details>
      ) : null}

      {state.trades
        .filter((trade) => trade.toUserId === viewer?.userId)
        .map((trade) => (
          <div className="birro-action-block" key={trade.id}>
            <p className="birro-prompt">
              Scambio proposto: ricevi {formatSalsicce(Number(trade.offer.money ?? 0))} e immobili{" "}
              {String(trade.offer.spaces ?? "")} · dai {formatSalsicce(Number(trade.request.money ?? 0))} e immobili{" "}
              {String(trade.request.spaces ?? "")}
            </p>
            <div className="birro-choice-row">
              <PanelForm onResolved={onResolved}
                action={respondTrade}
                gameId={state.id}
                fields={[{ name: "trade_id", value: trade.id }, { name: "decision", value: "accept" }]}
                buttons={[{ label: "Accetta" }]}
                compact
              />
              <PanelForm onResolved={onResolved}
                action={respondTrade}
                gameId={state.id}
                fields={[{ name: "trade_id", value: trade.id }, { name: "decision", value: "decline" }]}
                buttons={[{ label: "Rifiuta", outline: true }]}
                compact
              />
            </div>
          </div>
        ))}

      {state.isHost && state.gameStatus === "active" ? (
        <details className="birro-details">
          <summary>Gestione partita</summary>
          <div className="birro-choice-row">
            {state.phase === "paused" ? (
              <PanelForm onResolved={onResolved} action={resumeBirropoly} gameId={state.id} buttons={[{ label: "Riprendi", outline: true }]} compact />
            ) : (
              <PanelForm onResolved={onResolved} action={pauseBirropoly} gameId={state.id} buttons={[{ label: "Metti in pausa", outline: true }]} compact />
            )}
            <ConfirmAction
              action={concludeBirropoly}
              initial={BIRROPOLY_INITIAL_STATE}
              label="Concludi partita"
              confirmLabel="Concludi"
              description="Termina subito la partita: vince il giocatore con più ricchezza tra quelli ancora solventi. Le Salsicce verranno convertite in base al saldo finale."
              fields={{ game_id: state.id, idempotency_key: newKey() }}
            />
            <ConfirmAction
              action={cancelGame}
              initial={CANCEL_INITIAL}
              label="Annulla partita"
              confirmLabel="Annulla la partita"
              description="La partita verrà annullata. Nessuna Salsicca sarà convertita in Birre."
              fields={{ game_id: state.id }}
            />
          </div>
          <details className="birro-details">
            <summary>Trasferisci gestione</summary>
            <div className="birro-choice-row">
              {state.players
                .filter((player) => !player.bankrupt && player.userId !== state.hostId)
                .map((player) => (
                  <PanelForm onResolved={onResolved}
                    key={player.userId}
                    action={transferHost}
                    gameId={state.id}
                    fields={[{ name: "user_id", value: player.userId }]}
                    buttons={[{ label: `Passa a ${player.displayName}`, outline: true }]}
                    compact
                  />
                ))}
            </div>
          </details>
        </details>
      ) : null}

      {state.gameStatus === "active" && !viewer?.bankrupt && state.phase !== "finished" ? (
        <details className="birro-details">
          <summary>Dichiarati fallito</summary>
          <p className="birro-note">Prima di farlo, puoi vendere Tavoli, ipotecare immobili o proporre scambi.</p>
          <ConfirmAction
            action={declareBankruptcy}
            initial={BIRROPOLY_INITIAL_STATE}
            label="Dichiarati fallito"
            confirmLabel="Conferma fallimento"
            description="I tuoi immobili e le tue Salsicce verranno trasferiti al creditore. La conversione sarà zero."
            fields={{ game_id: state.id, idempotency_key: newKey(), creditor: tradeTo || "" }}
          />
        </details>
      ) : null}
    </section>
  );
}
