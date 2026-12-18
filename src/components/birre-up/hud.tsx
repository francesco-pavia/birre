"use client";

import type { BirreUpSnapshot } from "@/lib/birre-up/types";

export function formatRunTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function BirreUpHud({
  snapshot,
  soundEnabled,
  onPause,
  onToggleSound,
}: {
  snapshot: BirreUpSnapshot;
  soundEnabled: boolean;
  onPause: () => void;
  onToggleSound: () => void;
}) {
  return (
    <div className="bu-hud" aria-live="off">
      <div className="bu-hud-top">
        <div className="bu-altitude-panel">
          <span className="bu-zone-name">{snapshot.zoneName}</span>
          <span className="bu-hud-label">Quota</span>
          <strong>
            {Math.round(snapshot.altitude)} <small>m</small>
          </strong>
          <div className="bu-altitude-stats">
            <span>Record <b>{Math.round(snapshot.maxAltitude)} m</b></span>
            <span>Zona <b>{snapshot.zoneProgress}%</b></span>
            <span>🌭 <b>{snapshot.salsicce}</b></span>
            <span>Ricadute <b>{snapshot.falls}</b></span>
          </div>
          {snapshot.zoneComplete ? (
            <span className="bu-zone-done" role="status">Zona scalata! 🍺</span>
          ) : null}
        </div>
        <div className="bu-hud-actions">
          <span className="bu-timer" role="timer">
            {formatRunTime(snapshot.elapsedMs)}
          </span>
          <button type="button" className="bu-icon-button" onClick={onToggleSound} aria-label={soundEnabled ? "Disattiva audio" : "Attiva audio"}>
            {soundEnabled ? "🔊" : "🔇"}
          </button>
          <button type="button" className="bu-icon-button" onClick={onPause} aria-label="Metti in pausa">
            ❚❚
          </button>
        </div>
      </div>
    </div>
  );
}
