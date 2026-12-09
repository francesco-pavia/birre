"use client";

import { formatBirre, formatSalsicce, teamLabel } from "@/lib/birropoly/config";
import type { BirropolyState } from "@/lib/birropoly/types";

export function BirropolyResults({ state }: { state: BirropolyState }) {
  if (state.phase !== "finished") return null;

  const winner = state.players.find((player) => player.userId === state.winnerUserId);
  const standings = state.result.standings ?? [];
  const reward = state.myReward;
  const iWon = Boolean(winner && state.viewer && winner.userId === state.viewer.userId);

  return (
    <section className={`birro-results ${iWon ? "winner" : ""}`} aria-label="Risultati Birropoly">
      <div className="birro-results-hero">
        <p className="eyebrow">LA PARTITA È FINITA!</p>
        <h2>{winner ? `Vince ${winner.displayName}!` : "Partita conclusa"}</h2>
        {state.winnerTeam ? <p className="birro-note">Squadra vincitrice: {teamLabel(state.winnerTeam)}</p> : null}
        {iWon ? <p className="birro-confetti" aria-hidden="true">🍺 ✦ 🌭 ✦ 🍺</p> : null}
      </div>

      {reward ? (
        <div className="birro-conversion">
          <p className="eyebrow">LA TUA CONVERSIONE</p>
          <p className="birro-conversion-line">Saldo finale: <strong>{formatSalsicce(reward.eligibleSalsicce)}</strong></p>
          <p className="birro-conversion-line">Tasso: {reward.conversionRate} 🌭 = 1 🍺</p>
          <p className="birro-conversion-formula">
            <span className="birro-salsicce-flow">{formatSalsicce(reward.eligibleSalsicce)}</span>
            <span aria-hidden="true">÷ {reward.conversionRate} =</span>
            <span className="birro-birre-flow">{formatBirre(reward.birreAwarded)}</span>
          </p>
          <p className="birro-conversion-rest">Resto non convertito: {formatSalsicce(reward.salsicceRemainder)}</p>
          <h3>HAI GUADAGNATO {formatBirre(reward.birreAwarded)}!</h3>
        </div>
      ) : (
        <p className="birro-note">Nessuna conversione: la tua partita è terminata senza saldo idoneo.</p>
      )}

      <div className="birro-standings">
        <p className="eyebrow">CLASSIFICA FINALE</p>
        <ol>
          {standings.map((standing, index) => (
            <li key={standing.userId} className={standing.bankrupt ? "bankrupt" : ""}>
              <span className="birro-rank">{index + 1}°</span>
              <span className="birro-standing-name">
                {standing.displayName}
                {standing.team ? <small> · {teamLabel(standing.team)}</small> : null}
              </span>
              <span className="birro-standing-details">
                {formatSalsicce(standing.balance)} · {standing.properties} immobili · {standing.tavoli} Tavoli ·{" "}
                {standing.birrifici} Birrifici · {formatSalsicce(standing.rentCollected)} affitti incassati ·{" "}
                {formatSalsicce(standing.wealth)} ricchezza
              </span>
              {standing.bankrupt ? <span className="birro-bankrupt-tag">Fallito</span> : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
