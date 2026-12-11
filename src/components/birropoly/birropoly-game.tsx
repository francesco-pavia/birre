"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { ActionPanel } from "@/components/birropoly/action-panel";
import { BirropolyBoard } from "@/components/birropoly/board";
import { BirropolyDice } from "@/components/birropoly/dice";
import { PropertyCard } from "@/components/birropoly/property-card";
import { BirropolyResults } from "@/components/birropoly/results";
import { birropolyHeartbeat } from "@/lib/birropoly/actions";
import { modeLabel, phaseLabel } from "@/lib/birropoly/config";
import type { BirropolyActionState, BirropolyState } from "@/lib/birropoly/types";
import { playSoundWhenReady } from "@/lib/ui/sound-effects";

function eventLabel(event: { kind: string; payload: Record<string, unknown> }): string {
  const p = event.payload;
  switch (event.kind) {
    case "dice":
      return `🎲 ${String(p.die1)} + ${String(p.die2)}${p.doubles ? " · doppio" : ""}`;
    case "property_bought":
      return `🏷️ Immobile n. ${String(p.spaceIndex)} acquistato per ${String(p.price)} 🌭`;
    case "auction_won":
      return `🔨 Asta vinta: immobile n. ${String(p.spaceIndex)} per ${String(p.amount)} 🌭`;
    case "auction_started":
      return `🔨 Asta avviata per l’immobile n. ${String(p.spaceIndex)}`;
    case "bid":
      return `💰 Offerta di ${String(p.amount)} 🌭`;
    case "rent_paid_received":
      return `🧾 Affitto pagato: ${String(p.amount)} 🌭`;
    case "tax":
      return `💸 Tassa di ${String(p.amount)} 🌭`;
    case "partenza":
      return `🏁 Partenza: +200 🌭`;
    case "money":
      return `🌭 ${String(p.amount)} · ${String(p.reason)}`;
    case "card_drawn":
      return `🃏 Carta pescata`;
    case "card_resolved":
      return `🃏 ${String(p.text)}`;
    case "building":
      return `🔨 ${String(p.type)} costruito`;
    case "mortgage":
      return `📑 Immobile n. ${String(p.spaceIndex)} ipotecato`;
    case "bankruptcy":
      return `💥 Fallimento`;
    case "three_doubles":
      return `🚫 Tre doppi: al Centro di Disintossicazione`;
    case "jail":
      return `🚔 Centro di Disintossicazione`;
    case "team_vote":
      return `🗳️ Voto di squadra: ${p.approve ? "sì" : "no"}`;
    case "game_paused":
      return `⏸️ Partita in pausa`;
    case "game_resumed":
      return `▶️ Partita ripresa`;
    case "game_finished":
      return `🏆 Partita conclusa`;
    default:
      return event.kind.replace(/_/g, " ");
  }
}

export function BirropolyGame({ initial }: { initial: BirropolyState }) {
  const [state, setState] = useState(initial);
  const [selected, setSelected] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);

  // Server refreshes (including Realtime signals) replace the local snapshot.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setState(initial), [initial]);

  const onResolved = useCallback((result: BirropolyActionState) => {
    setRolling(false);
    if (result.state) setState(result.state);
  }, []);

  const onRollStart = useCallback(() => {
    setRolling(true);
    playSoundWhenReady("dice");
  }, []);

  useEffect(() => {
    const beat = () => void birropolyHeartbeat(state.id);
    beat();
    const timer = setInterval(beat, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state.id]);

  return (
    <div className="birro-game-shell">
      <header className="birro-game-header">
        <div>
          <p className="eyebrow">BIRROPOLY · {modeLabel(state.mode)}</p>
          <h1>{state.title}</h1>
          <p className="birro-phase-badge">{phaseLabel(state.phase)}</p>
        </div>
        <Link className="back-link" href="/play/birropoly">
          ← Esci
        </Link>
      </header>

      <div className="birro-game-layout">
        <div className="birro-game-main">
          <BirropolyBoard state={state} onSelect={setSelected} selected={selected} />
          <BirropolyDice state={state} rolling={rolling} />
          <BirropolyResults state={state} />
        </div>
        <aside className="birro-game-side">
          <ActionPanel
            state={state}
            onShowProperty={setSelected}
            onResolved={onResolved}
            onRollStart={onRollStart}
          />
          <section className="birro-players-panel" aria-label="Giocatori">
            <p className="eyebrow">GIOCATORI</p>
            <ul>
              {state.players.map((player) => (
                <li key={player.userId} className={player.bankrupt ? "bankrupt" : ""}>
                  <span
                    className={`birro-player-dot ${player.team ?? ""}`}
                    style={{ ["--token-color" as string]: `var(--member-${(player.turnOrder % 12) + 1})` }}
                  />
                  <span>
                    {player.displayName}
                    {player.team ? <small> · {player.team === "birre" ? "Birre" : "Salsicce"}</small> : null}
                  </span>
                  <span className="mono">{player.online ? "●" : "○"}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="birro-log" aria-label="Registro attività">
            <p className="eyebrow">ATTIVITÀ</p>
            <ol>
              {state.events.slice(0, 18).map((event) => (
                <li key={event.id}>
                  <span>{eventLabel(event)}</span>
                  <time dateTime={event.createdAt}>
                    {new Date(event.createdAt).toLocaleTimeString("it-IT", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Europe/Zurich",
                    })}
                  </time>
                </li>
              ))}
            </ol>
            {state.events.length === 0 ? <p className="birro-note">Nessuna azione registrata.</p> : null}
          </section>
        </aside>
      </div>

      {selected !== null ? (
        <PropertyCard state={state} spaceIndex={selected} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}
