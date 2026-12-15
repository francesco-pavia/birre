// Small, dependency-free synthesised cues for the prototype. No audio files
// are downloaded; all sounds obey the same mute toggle as the rest of the run.

type AudioContextLike = {
  currentTime: number;
  state: string;
  resume(): Promise<void>;
  createOscillator(): {
    type: OscillatorType;
    frequency: { setValueAtTime(value: number, time: number): void; exponentialRampToValueAtTime(value: number, time: number): void };
    connect(node: unknown): void;
    start(time: number): void;
    stop(time: number): void;
  };
  createGain(): {
    gain: { setValueAtTime(value: number, time: number): void; exponentialRampToValueAtTime(value: number, time: number): void };
    connect(node: unknown): void;
  };
  destination: unknown;
};

let context: AudioContextLike | null = null;
let muted = false;

export function setBirreUpMuted(value: boolean): void {
  muted = value;
}

function getContext(): AudioContextLike | null {
  if (muted || typeof window === "undefined") return null;
  try {
    if (!context) {
      const constructor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
      if (!constructor) return null;
      context = new constructor();
    }
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

function cue(from: number, to: number, duration: number, volume: number, type: OscillatorType): void {
  const audio = getContext();
  if (!audio) return;
  try {
    const start = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  } catch {
    // Audio is decorative; anything blocked by the browser is ignored.
  }
}

export function playBirreUpJump(): void {
  cue(330, 660, 0.12, 0.05, "triangle");
}

export function playBirreUpCollect(): void {
  cue(740, 1180, 0.16, 0.05, "sine");
}

export function playBirreUpFall(): void {
  cue(420, 110, 0.35, 0.06, "sawtooth");
}

export function playBirreUpLand(): void {
  cue(160, 90, 0.1, 0.035, "sine");
}

export function playBirreUpFinish(): void {
  cue(520, 1040, 0.45, 0.06, "triangle");
}
