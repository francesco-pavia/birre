"use client";

import type { BirreUpSnapshot } from "@/lib/birre-up/types";
import { BIRRE_UP_WORLD, BIRRE_UP_ZONE } from "@/lib/birre-up/config";

export function formatRunTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function BirreUpHud({
  snapshot,
  muted,
  onPause,
  onToggleMute,
  onFullscreen,
}: {
  snapshot: BirreUpSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onFullscreen: () => void;
}) {
  const progress = Math.min(
    100,
    Math.round((snapshot.maxAltitude / BIRRE_UP_WORLD.zoneTopAltitude) * 100),
  );

  return (
    <div className="bu-hud" aria-live="off">
      <div className="bu-hud-top">
        <div className="bu-altitude-panel">
          <span className="bu-hud-label">Quota</span>
          <strong>
            {Math.round(snapshot.altitude)} <small>m</small>
          </strong>
          <span className="bu-hud-record">Record corsa {Math.round(snapshot.maxAltitude)} m</span>
        </div>
        <div className="bu-hud-actions">
          <span className="bu-timer" role="timer">
            {formatRunTime(snapshot.elapsedMs)}
          </span>
          <button type="button" className="bu-icon-button" onClick={onToggleMute} aria-label={muted ? "Attiva audio" : "Disattiva audio"}>
            {muted ? "🔇" : "🔊"}
          </button>
          <button type="button" className="bu-icon-button" onClick={onFullscreen} aria-label="Schermo intero">
            ⛶
          </button>
          <button type="button" className="bu-icon-button" onClick={onPause} aria-label="Metti in pausa">
            ❚❚
          </button>
        </div>
      </div>

      <div className="bu-zone-panel">
        <span className="bu-zone-name">{BIRRE_UP_ZONE.name}</span>
        <span className="bu-zone-bar" role="img" aria-label={`Progresso zona ${progress}%`}>
          <span style={{ width: `${progress}%` }} />
        </span>
        <span className="bu-zone-stats">
          🌭 {snapshot.salsicce} · ricadute {snapshot.falls}
        </span>
        {snapshot.zoneComplete ? (
          <span className="bu-zone-done" role="status">Zona scalata! 🍺</span>
        ) : null}
      </div>
    </div>
  );
}
