"use client";

import { useMemo, useState } from "react";

import {
  boardCoordinates,
  boardSize,
  groupColor,
  ownerColor,
  ownerInitial,
  ownerLabel,
} from "@/lib/birropoly/config";
import type { BirropolySpace, BirropolyState } from "@/lib/birropoly/types";

const SIDE = boardSize();

function tokenLabel(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

type Cell = { space: BirropolySpace | null; row: number; col: number };

export function BirropolyBoard({
  state,
  onSelect,
  selected,
}: {
  state: BirropolyState;
  onSelect: (index: number) => void;
  selected: number | null;
}) {
  const [zoom, setZoom] = useState(1);

  const cells = useMemo<Cell[]>(() => {
    const map = new Map<number, Cell>();
    for (const space of state.spaces) {
      const { row, col } = boardCoordinates(space.spaceIndex);
      map.set(row * SIDE + col, { space, row, col });
    }
    return Array.from({ length: SIDE * SIDE }, (_, index) => {
      const existing = map.get(index);
      if (existing) return existing;
      return { space: null, row: Math.floor(index / SIDE), col: index % SIDE };
    });
  }, [state.spaces]);

  return (
    <section className="birro-board-section" aria-label="Tabellone Birropoly">
      <div className="birro-board-toolbar">
        <span className="eyebrow">TABELLONE</span>
        <div className="birro-zoom-controls" aria-label="Zoom del tabellone">
          <button
            type="button"
            className="button button-outline birro-zoom-button"
            onClick={() => setZoom((value) => Math.max(0.65, Number((value - 0.15).toFixed(2))))}
            aria-label="Riduci il tabellone"
          >
            −
          </button>
          <span className="mono">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="button button-outline birro-zoom-button"
            onClick={() => setZoom((value) => Math.min(1.8, Number((value + 0.15).toFixed(2))))}
            aria-label="Ingrandisci il tabellone"
          >
            +
          </button>
        </div>
      </div>
      <div className="birro-board-viewport">
        <div
          className="birro-board-grid"
          style={{ transform: `scale(${zoom})`, gridTemplateColumns: `repeat(${SIDE}, minmax(0, 1fr))` }}
        >
          {cells.map((cell, index) => {
            if (!cell.space) {
              return (
                <div key={`empty-${index}`} className="birro-cell birro-cell-empty" aria-hidden="true" />
              );
            }
            const space = cell.space;
            const property = state.properties.find((item) => item.spaceIndex === space.spaceIndex);
            const color = groupColor(state, space);
            const owner = ownerColor(state, space.spaceIndex);
            const ownerMark = ownerInitial(state, space.spaceIndex);
            const tokens = state.players.filter((player) => player.position === space.spaceIndex);
            const isSelected = selected === space.spaceIndex;
            return (
              <button
                key={`space-${space.spaceIndex}`}
                type="button"
                className={`birro-cell birro-tile ${owner ? "owned" : ""} ${isSelected ? "selected" : ""}`}
                style={{
                  ["--tile-color" as string]: color,
                  ["--owner-color" as string]: owner ?? "transparent",
                }}
                onClick={() => onSelect(space.spaceIndex)}
                aria-label={`Casella ${space.spaceIndex}: ${space.nameIt}${property?.ownerUserId || property?.ownerTeam ? `, proprietà di ${ownerLabel(state, space.spaceIndex)}` : ""}`}
              >
                <span className="birro-tile-index">{space.spaceIndex}</span>
                <span className="birro-tile-name">{space.nameIt}</span>
                {space.price ? <span className="birro-tile-price">{space.price} 🌭</span> : null}
                {owner && ownerMark ? (
                  <span
                    className="birro-owner-badge"
                    style={{ backgroundColor: owner }}
                    title={`Proprietario: ${ownerLabel(state, space.spaceIndex)}`}
                  >
                    {ownerMark}
                  </span>
                ) : null}
                {property?.mortgaged ? <span className="birro-tile-flag">Ipotecato</span> : null}
                {property && (property.tavoli > 0 || property.birrificio) ? (
                  <span className="birro-tile-build" aria-label="Costruzioni">
                    {property.birrificio ? "🏭" : "🪑".repeat(property.tavoli)}
                  </span>
                ) : null}
                {tokens.length > 0 ? (
                  <span className="birro-tile-tokens" aria-label={`Giocatori: ${tokens.map((token) => token.displayName).join(", ")}`}>
                    {tokens.slice(0, 4).map((token) => (
                      <span
                        key={token.userId}
                        className={`birro-token ${token.team ?? ""} ${token.bankrupt ? "bankrupt" : ""}`}
                        style={{ ["--token-color" as string]: `var(--member-${(token.turnOrder % 12) + 1})` }}
                        title={`${token.displayName}${token.team ? ` · ${token.team === "birre" ? "Birre" : "Salsicce"}` : ""}`}
                      >
                        {tokenLabel(token.displayName)}
                      </span>
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="birro-center-panel" aria-hidden="true">
            <div className="birro-center-word">
              {["B", "I", "R", "R", "O"].map((letter, index) => (
                <span key={`birro-${index}`}>{letter}</span>
              ))}
            </div>
            <div className="birro-center-word second">
              {["P", "O", "L", "Y"].map((letter, index) => (
                <span key={`poly-${index}`}>{letter}</span>
              ))}
            </div>
            <span className="birro-center-subtitle">Compra · Costruisci · Riscuoti</span>
          </div>
        </div>
      </div>
      <p className="birro-board-hint">
        Tocca una casella per la carta. Usa + e − per ingrandire il tabellone; trascina orizzontalmente se necessario.
      </p>
    </section>
  );
}
