// Small, dependency-free synthesised cues for the prototype. No audio files
// are downloaded; all sounds obey the same mute toggle as the rest of the run.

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
  createGain(): {
    gain: {
      setValueAtTime(value: number, time: number): void;
      exponentialRampToValueAtTime(value: number, time: number): void;
    };
    connect(node: unknown): void;
  };
  destination: unknown;
};

type Cue = {
  from: number;
  to: number;
  duration: number;
  volume: number;
  type: OscillatorType;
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
    return context;
  } catch {
    return null;
  }
}

/** Call from a real user gesture so mobile browsers allow sound from the first jump. */
export function unlockBirreUpAudio(): void {
  const audio = getContext();
  if (audio && audio.state === "suspended") void audio.resume().catch(() => undefined);
}

function playCue(audio: AudioContextLike, cue: Cue): void {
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
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + cue.duration + 0.01);
  } catch {
    // Audio is decorative; anything blocked by the browser is ignored.
  }
}

function cue(from: number, to: number, duration: number, volume: number, type: OscillatorType): void {
  const audio = getContext();
  if (!audio) return;
  if (audio.state === "suspended") {
    // iOS keeps a fresh context suspended until a gesture; schedule the cue
    // only after resume so it is not lost while the clock is paused.
    void audio
      .resume()
      .then(() => playCue(audio, { from, to, duration, volume, type }))
      .catch(() => undefined);
    return;
  }
  playCue(audio, { from, to, duration, volume, type });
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
