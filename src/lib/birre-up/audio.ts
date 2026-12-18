// Birre Up! cues are synthesised with Web Audio, so no assets are downloaded.
// They follow the group-wide Effetti sonori setting and volume from Profilo.

import {
  getSoundEnabledSnapshot,
  getSoundVolumeSnapshot,
  subscribeSoundVolume,
} from "@/lib/ui/sound-effects";

type GainLike = {
  gain: {
    value: number;
    setValueAtTime(value: number, time: number): void;
    exponentialRampToValueAtTime(value: number, time: number): void;
  };
  connect(node: unknown): void;
};

type AudioContextLike = {
  currentTime: number;
  state: string;
  resume(): Promise<void>;
  createOscillator(): {
    type: OscillatorType;
    frequency: {
      setValueAtTime(value: number, time: number): void;
      exponentialRampToValueAtTime(value: number, time: number): void;
    };
    connect(node: unknown): void;
    start(time: number): void;
    stop(time: number): void;
  };
  createGain(): GainLike;
  destination: unknown;
};

type CueName = "jump" | "land" | "bounce" | "collect" | "fall" | "splash" | "zone" | "finish";

type Cue = {
  from: number;
  to: number;
  duration: number;
  volume: number;
  type: OscillatorType;
};

const CUES: Record<CueName, Cue> = {
  jump: { from: 330, to: 660, duration: 0.12, volume: 0.05, type: "triangle" },
  land: { from: 160, to: 90, duration: 0.1, volume: 0.035, type: "sine" },
  bounce: { from: 220, to: 880, duration: 0.22, volume: 0.06, type: "sine" },
  collect: { from: 740, to: 1180, duration: 0.16, volume: 0.05, type: "sine" },
  fall: { from: 420, to: 110, duration: 0.35, volume: 0.06, type: "sawtooth" },
  splash: { from: 900, to: 180, duration: 0.4, volume: 0.07, type: "triangle" },
  zone: { from: 520, to: 1040, duration: 0.45, volume: 0.06, type: "triangle" },
  finish: { from: 520, to: 1040, duration: 0.45, volume: 0.06, type: "triangle" },
};

const THROTTLE_MS: Record<CueName, number> = {
  jump: 90,
  land: 90,
  bounce: 120,
  collect: 70,
  fall: 400,
  splash: 400,
  zone: 1000,
  finish: 1000,
};

let context: AudioContextLike | null = null;
let masterGain: GainLike | null = null;
const lastPlayed = new Map<CueName, number>();

function getContext(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  try {
    if (!context) {
      const constructor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
      if (!constructor) return null;
      context = new constructor();
      const gain = context.createGain();
      gain.gain.value = getSoundVolumeSnapshot() / 100;
      gain.connect(context.destination);
      masterGain = gain;
    }
    return context;
  } catch {
    return null;
  }
}

function syncVolume(): void {
  const audio = getContext();
  if (!audio || !masterGain) return;
  try {
    masterGain.gain.setValueAtTime(getSoundVolumeSnapshot() / 100, audio.currentTime);
  } catch {
    // A blocked context simply keeps its previous gain.
  }
}

if (typeof window !== "undefined") {
  subscribeSoundVolume(syncVolume);
}

/** Call from a real user gesture so mobile browsers allow sound from the first jump. */
export function unlockBirreUpAudio(): void {
  const audio = getContext();
  if (audio && audio.state === "suspended") void audio.resume().catch(() => undefined);
}

function playCue(audio: AudioContextLike, name: CueName): void {
  const cue = CUES[name];
  try {
    const start = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = cue.type;
    oscillator.frequency.setValueAtTime(cue.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(cue.to, 1), start + cue.duration);
    gain.gain.setValueAtTime(cue.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + cue.duration);
    oscillator.connect(gain);
    gain.connect(masterGain ?? audio.destination);
    oscillator.start(start);
    oscillator.stop(start + cue.duration + 0.01);
  } catch {
    // Audio is decorative; anything blocked by the browser is ignored.
  }
}

function cue(name: CueName): void {
  if (!getSoundEnabledSnapshot()) return;
  if (typeof document !== "undefined" && document.hidden) return;
  const audio = getContext();
  if (!audio) return;
  const now = Date.now();
  if (now - (lastPlayed.get(name) ?? 0) < THROTTLE_MS[name]) return;
  lastPlayed.set(name, now);
  if (audio.state === "suspended") {
    void audio
      .resume()
      .then(() => playCue(audio, name))
      .catch(() => undefined);
    return;
  }
  playCue(audio, name);
}

export function playBirreUpJump(): void {
  cue("jump");
}

export function playBirreUpLand(): void {
  cue("land");
}

export function playBirreUpBounce(): void {
  cue("bounce");
}

export function playBirreUpCollect(): void {
  cue("collect");
}

export function playBirreUpFall(): void {
  cue("fall");
}

export function playBirreUpSplash(): void {
  cue("splash");
}

export function playBirreUpZone(): void {
  cue("zone");
}

export function playBirreUpFinish(): void {
  cue("finish");
}
