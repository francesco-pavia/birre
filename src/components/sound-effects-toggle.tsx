"use client";

import { useSyncExternalStore } from "react";

import {
  getSoundEnabledServerSnapshot,
  getSoundEnabledSnapshot,
  playSound,
  setSoundEnabled,
  subscribeSoundEnabled,
} from "@/lib/ui/sound-effects";

/** Master switch for every effect managed by the sound service. */
export function SoundEffectsToggle() {
  const enabled = useSyncExternalStore(
    subscribeSoundEnabled,
    getSoundEnabledSnapshot,
    getSoundEnabledServerSnapshot,
  );

  return (
    <label className="sound-toggle">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => {
          const next = event.target.checked;
          setSoundEnabled(next);
          if (next) playSound("click");
        }}
      />
      <span>{enabled ? "Attivo" : "Disattivato"}</span>
    </label>
  );
}
