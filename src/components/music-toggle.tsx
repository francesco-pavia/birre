"use client";

import { useSyncExternalStore } from "react";

import {
  getMusicServerSnapshot,
  getMusicSnapshot,
  setMusicEnabled,
  subscribeMusic,
} from "@/lib/ui/background-music";

export function MusicToggle() {
  const enabled = useSyncExternalStore(
    subscribeMusic,
    getMusicSnapshot,
    getMusicServerSnapshot,
  );

  return (
    <label className="sound-toggle">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => setMusicEnabled(event.target.checked)}
      />
      <span>{enabled ? "Attivo" : "Disattivato"}</span>
    </label>
  );
}
