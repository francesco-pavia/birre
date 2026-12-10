/**
 * Centralized UI sounds: a short soft tick for nearly everything, a cheerful
 * bell for recap continuation and the season insignia, a coin chime for Birre
 * gains, a softer descending chime for Birre losses, a ratchet tick while the
 * wheel spins, a dice roll for Birropoly, a paper rustle for the Cronache
 * journal and a camera click for the Bacheca delle Memorie. Assets are decoded
 * once. No background music lives here.
 */

export type SoundEffect =
  | "click"
  | "achievement"
  | "coin"
  | "loss"
  | "spin"
  | "dice"
  | "journal"
  | "bacheca";

const SOURCES: Record<SoundEffect, string> = {
  click: "/sounds/click.wav",
  achievement: "/sounds/achievement.wav",
  coin: "/sounds/coin.wav",
  loss: "/sounds/loss.wav",
  spin: "/sounds/spin.wav",
  dice: "/sounds/dice.wav",
  journal: "/sounds/journal.wav",
  bacheca: "/sounds/bacheca.wav",
};

const EFFECTS = Object.keys(SOURCES) as SoundEffect[];

/** Minimum gap between two plays of the same effect, in milliseconds. */
const THROTTLE_MS: Record<SoundEffect, number> = {
  click: 100,
  achievement: 600,
  coin: 60,
  loss: 60,
  spin: 70,
  dice: 1200,
  journal: 400,
  bacheca: 300,
};

const ENABLED_KEY = "birre-sound-effects";
const LEGACY_KEY = "birre-nav-sound";
const VOLUME_KEY = "birre-sound-effects-volume";
const DEFAULT_ENABLED = true;
const DEFAULT_VOLUME = 60;

type AudioContextConstructor = typeof AudioContext;

let context: AudioContext | null = null;
let masterGain: GainNode | null = null;
let preloadPromise: Promise<void> | null = null;
const buffers = new Map<SoundEffect, AudioBuffer>();
const lastPlayed = new Map<SoundEffect, number>();
const activeSources = new Map<SoundEffect, AudioBufferSourceNode>();

/** Tiny external store shared by the settings controls and playback. */
const listeners = new Set<() => void>();
let cachedEnabled: boolean | null = null;
let cachedVolume: number | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function readEnabled(): boolean {
  if (typeof window === "undefined") return DEFAULT_ENABLED;
  try {
    const stored = window.localStorage.getItem(ENABLED_KEY);
    if (stored === null) {
      // Members who had muted the old navigation sound keep their choice.
      const legacy = window.localStorage.getItem(LEGACY_KEY);
      if (legacy !== null) {
        const enabled = legacy !== "off";
        window.localStorage.setItem(ENABLED_KEY, enabled ? "on" : "off");
        window.localStorage.removeItem(LEGACY_KEY);
        return enabled;
      }
    }
    return stored !== "off";
  } catch {
    // Storage can be blocked (private mode); keep the default.
    return DEFAULT_ENABLED;
  }
}

function readVolume(): number {
  if (typeof window === "undefined") return DEFAULT_VOLUME;
  try {
    const stored = window.localStorage.getItem(VOLUME_KEY);
    if (stored === null) return DEFAULT_VOLUME;
    const parsed = Number(stored);
    if (!Number.isFinite(parsed)) return DEFAULT_VOLUME;
    return Math.min(100, Math.max(0, Math.round(parsed)));
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function subscribeSoundEnabled(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSoundEnabledSnapshot(): boolean {
  cachedEnabled ??= readEnabled();
  return cachedEnabled;
}

export function getSoundEnabledServerSnapshot(): boolean {
  return DEFAULT_ENABLED;
}

export function subscribeSoundVolume(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSoundVolumeSnapshot(): number {
  cachedVolume ??= readVolume();
  return cachedVolume;
}

export function getSoundVolumeServerSnapshot(): number {
  return DEFAULT_VOLUME;
}

export function setSoundEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ENABLED_KEY, enabled ? "on" : "off");
    }
  } catch {
    // The preference just won't persist; the session still respects it.
  }
  if (!enabled) {
    for (const [effect, source] of activeSources) {
      try {
        source.stop();
      } catch {
        // Already ended.
      }
      activeSources.delete(effect);
    }
  }
  notify();
}

export function setSoundVolume(volume: number): void {
  const clamped = Math.min(100, Math.max(0, Math.round(volume)));
  cachedVolume = clamped;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOLUME_KEY, String(clamped));
    }
  } catch {
    // The preference just won't persist; the session still respects it.
  }
  if (masterGain && context) {
    masterGain.gain.setValueAtTime(clamped / 100, context.currentTime);
  }
  notify();
}

export function isSoundEffect(value: string): value is SoundEffect {
  return (EFFECTS as string[]).includes(value);
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const AudioCtor: AudioContextConstructor | undefined =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      context = new AudioCtor();
      masterGain = context.createGain();
      masterGain.gain.value = getSoundVolumeSnapshot() / 100;
      masterGain.connect(context.destination);
    } catch {
      context = null;
      masterGain = null;
      return null;
    }
  }
  return context;
}

function decode(contextToUse: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const result = contextToUse.decodeAudioData(data, resolve, reject);
    if (result && typeof result.then === "function") void result.then(resolve, reject);
  });
}

/**
 * Starts fetching and decoding the assets. Safe to call on mount: a suspended
 * context can still decode, and playback is unlocked by a later user gesture.
 */
export function preloadSounds(): void {
  if (typeof window === "undefined" || preloadPromise) return;
  const audio = getContext();
  if (!audio) return;
  preloadPromise = Promise.all(
    EFFECTS.map(async (effect) => {
      try {
        const response = await fetch(SOURCES[effect]);
        if (!response.ok) return;
        buffers.set(effect, await decode(audio, await response.arrayBuffer()));
      } catch {
        // A missing or undecodable asset simply leaves that effect silent.
      }
    }),
  ).then(() => undefined);
}

/** Must be called inside a user gesture so iOS unlocks audio playback. */
export function resumeSoundContext(): void {
  const audio = getContext();
  if (audio && audio.state === "suspended") void audio.resume().catch(() => {});
}

/**
 * Plays an effect right at the call site. If the asset is still decoding, the
 * sound is replayed as soon as preloading finishes, so the first reward is not
 * silent while later ones (at arrival) are audible.
 */
export function playSoundWhenReady(effect: SoundEffect): void {
  playSound(effect);
  if (buffers.has(effect)) return;
  preloadSounds();
  void preloadPromise?.then(() => {
    if (buffers.has(effect)) playSound(effect);
  });
}

/** Plays an effect. Never throws and never blocks the underlying interaction. */
export function playSound(effect: SoundEffect = "click"): void {
  if (!getSoundEnabledSnapshot()) return;
  if (typeof document !== "undefined" && document.hidden) return;

  const audio = getContext();
  if (!audio || !masterGain) return;
  if (audio.state === "suspended") void audio.resume().catch(() => {});

  const now = Date.now();
  if (now - (lastPlayed.get(effect) ?? 0) < THROTTLE_MS[effect]) return;

  const buffer = buffers.get(effect);
  if (!buffer) return;

  try {
    const previous = activeSources.get(effect);
    if (previous) {
      try {
        previous.stop();
      } catch {
        // Already ended.
      }
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(masterGain);
    source.onended = () => {
      if (activeSources.get(effect) === source) activeSources.delete(effect);
    };
    source.start();
    activeSources.set(effect, source);
    lastPlayed.set(effect, now);
  } catch {
    // Playback must never interfere with the interaction that triggered it.
  }
}
