"use client";

import { useId, useSyncExternalStore } from "react";

import {
  getMusicVolumeServerSnapshot,
  getMusicVolumeSnapshot,
  setMusicVolume,
  subscribeMusicVolume,
} from "@/lib/ui/background-music";
import {
  getSoundVolumeServerSnapshot,
  getSoundVolumeSnapshot,
  setSoundVolume,
  subscribeSoundVolume,
} from "@/lib/ui/sound-effects";

function Slider({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <span className="volume-control">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id}>{value}%</output>
    </span>
  );
}

export function SoundVolumeSlider() {
  const id = useId();
  const value = useSyncExternalStore(
    subscribeSoundVolume,
    getSoundVolumeSnapshot,
    getSoundVolumeServerSnapshot,
  );
  return <Slider id={id} label="Volume effetti" value={value} onChange={setSoundVolume} />;
}

export function MusicVolumeSlider() {
  const id = useId();
  const value = useSyncExternalStore(
    subscribeMusicVolume,
    getMusicVolumeSnapshot,
    getMusicVolumeServerSnapshot,
  );
  return <Slider id={id} label="Volume musica" value={value} onChange={setMusicVolume} />;
}
