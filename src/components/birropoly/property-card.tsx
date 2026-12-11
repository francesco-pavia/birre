"use client";

import { useEffect, useState } from "react";

import { BirropolyActionForm } from "@/components/birropoly/action-form";
import {
  approveAction,
  buildTavolo,
  buyProperty,
  declineProperty,
  mortgageProperty,
  sellBuilding,
  unmortgageProperty,
} from "@/lib/birropoly/actions";
import {
  formatSalsicce,
  groupColor,
  groupLabel,
  newKey,
  ownerColor,
  ownerLabel,
  rentRows,
} from "@/lib/birropoly/config";
import type { BirropolyState } from "@/lib/birropoly/types";

export function PropertyCard({
  state,
  spaceIndex,
  onClose,
}: {
  state: BirropolyState;
  spaceIndex: number;
  onClose: () => void;
}) {
  const space = state.spaces.find((item) => item.spaceIndex === spaceIndex);
  const property = state.properties.find((item) => item.spaceIndex === spaceIndex);
  const [approvalKey, setApprovalKey] = useState(newKey);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!space) return null;

  const isOwned = Boolean(property?.ownerUserId || property?.ownerTeam);
  const viewerTeam = state.viewer?.team ?? null;
  const iOwn =
    property?.ownerUserId === state.viewer?.userId ||
    (viewerTeam !== null && property?.ownerTeam === viewerTeam);
  const canBuy =
    state.phase === "awaiting_purchase" && state.pendingSpace === spaceIndex && state.isMyTurn && !isOwned;
  const purchasable = space.kind === "property" || space.kind === "birrificio" || space.kind === "servizio";
  const group = state.groups.find((item) => item.id === space.groupId);
  const owner = ownerColor(state, spaceIndex);

  return (
    <div className="birro-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="birro-property-card"
        role="dialog"
        aria-modal="true"
        aria-label={`Carta immobile ${space.nameIt}`}
        style={{
          ["--card-color" as string]: groupColor(state, space),
          ["--owner-color" as string]: owner ?? "transparent",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="birro-close" onClick={onClose} aria-label="Chiudi la carta">
          ×
        </button>
        <p className="eyebrow">{groupLabel(state, space) || space.kind.toUpperCase()}</p>
        <h2>{space.nameIt}</h2>
        <p className="birro-card-status">
          {isOwned ? (
            <>
              <span className="birro-owner-chip" style={{ backgroundColor: owner ?? "transparent" }} aria-hidden="true" />
              Proprietario: {ownerLabel(state, spaceIndex)}
            </>
          ) : (
            "Di proprietà della Banca"
          )}
          {property?.mortgaged ? " · Ipotecato" : ""}
        </p>

        {purchasable ? (
          <dl className="birro-card-stats">
            <div>
              <dt>Prezzo</dt>
              <dd>{formatSalsicce(space.price ?? 0)}</dd>
            </div>
            {space.mortgageValue ? (
              <div>
                <dt>Ipoteca</dt>
                <dd>{formatSalsicce(space.mortgageValue)}</dd>
              </div>
            ) : null}
            {group ? (
              <div>
                <dt>Costo Tavolo</dt>
                <dd>{formatSalsicce(group.buildingCost)}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        {rentRows(space).length > 0 && space.kind === "property" ? (
          <div className="birro-rent-table">
            <p className="eyebrow">AFFITTI</p>
            <ul>
              {rentRows(space).map((row) => (
                <li key={row.label}>
                  <span>{row.label}</span>
                  <strong>{formatSalsicce(row.value)}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {space.kind === "birrificio" && space.rents.length > 0 ? (
          <p className="birro-note">
            Affitto in base ai Birrifici posseduti: {space.rents.map((value) => formatSalsicce(value)).join(" · ")}
          </p>
        ) : null}
        {space.kind === "servizio" && space.rents.length > 0 ? (
          <p className="birro-note">Affitto: lancio dei dadi × {space.rents.join(" / ")} per servizio posseduto.</p>
        ) : null}

        {iOwn && property && (property.tavoli > 0 || property.birrificio) ? (
          <p className="birro-note">
            {property.birrificio ? "1 Birrificio" : `${property.tavoli} Tavoli`} su questo immobile.
          </p>
        ) : null}

        {state.mode === "teams" && spaceIndex >= 0 ? (
          <details className="birro-approval-box">
            <summary>Voto di squadra</summary>
            <p>Condividi questa chiave con i compagni, poi vota. In caso di parità decide il giocatore di turno.</p>
            <code>{approvalKey}</code>
            <button type="button" className="button button-outline" onClick={() => setApprovalKey(newKey())}>
              Nuova chiave
            </button>
            <BirropolyActionForm
              action={approveAction}
              gameId={state.id}
              fields={[
                { name: "approval_key", value: approvalKey },
                { name: "decision", value: "approve" },
              ]}
              buttons={[{ label: "Approva", outline: true }]}
              compact
            />
            <BirropolyActionForm
              action={approveAction}
              gameId={state.id}
              fields={[
                { name: "approval_key", value: approvalKey },
                { name: "decision", value: "decline" },
              ]}
              buttons={[{ label: "Rifiuta", outline: true }]}
              compact
            />
          </details>
        ) : null}

        <div className="birro-card-actions">
          {canBuy ? (
            <>
              <BirropolyActionForm
                action={buyProperty}
                gameId={state.id}
                buttons={[{ label: `Compra ${formatSalsicce(space.price ?? 0)}` }]}
                sound="coin"
                compact
              />
              <BirropolyActionForm
                action={declineProperty}
                gameId={state.id}
                buttons={[{ label: "Rifiuta e indici asta", outline: true }]}
                compact
              />
            </>
          ) : null}

          {iOwn && purchasable && state.phase === "active" && state.isMyTurn ? (
            <>
              {space.kind === "property" && !property?.birrificio ? (
                <BirropolyActionForm
                  action={buildTavolo}
                  gameId={state.id}
                  fields={[
                    { name: "space_index", value: String(spaceIndex) },
                    { name: "approval_key", value: approvalKey },
                  ]}
                  buttons={[{ label: property && property.tavoli === 4 ? "Costruisci Birrificio" : "Costruisci Tavolo" }]}
                  compact
                />
              ) : null}
              {property && (property.tavoli > 0 || property.birrificio) ? (
                <BirropolyActionForm
                  action={sellBuilding}
                  gameId={state.id}
                  fields={[
                    { name: "space_index", value: String(spaceIndex) },
                    { name: "approval_key", value: approvalKey },
                  ]}
                  buttons={[{ label: "Vendi Tavolo", outline: true }]}
                  compact
                />
              ) : null}
              {property?.mortgaged ? (
                <BirropolyActionForm
                  action={unmortgageProperty}
                  gameId={state.id}
                  fields={[
                    { name: "space_index", value: String(spaceIndex) },
                    { name: "approval_key", value: approvalKey },
                  ]}
                  buttons={[{ label: "Riscatta", outline: true }]}
                  compact
                />
              ) : (
                <BirropolyActionForm
                  action={mortgageProperty}
                  gameId={state.id}
                  fields={[
                    { name: "space_index", value: String(spaceIndex) },
                    { name: "approval_key", value: approvalKey },
                  ]}
                  buttons={[{ label: "Ipoteca", outline: true }]}
                  compact
                />
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
