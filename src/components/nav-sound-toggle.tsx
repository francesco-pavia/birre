"use client";

import { useSyncExternalStore } from "react";

import {
  getNavSoundServerSnapshot,
  getNavSoundSnapshot,
  playNavClick,
  setNavSound,
  subscribeNavSound,
} from "@/lib/ui/navigation-sound";

export function NavSoundToggle() {
  const enabled = useSyncExternalStore(
    subscribeNavSound,
    getNavSoundSnapshot,
    getNavSoundServerSnapshot,
  );

  return (
    <label className="sound-toggle">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => {
          const next = event.target.checked;
          setNavSound(next);
          if (next) playNavClick();
        }}
      />
      <span>{enabled ? "Attivo" : "Disattivato"}</span>
    </label>
  );
}
