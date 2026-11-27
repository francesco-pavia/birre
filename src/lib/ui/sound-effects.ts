/**
 * One centralized UI sound: a short, soft tick. The same sound is used for
 * every interactive feedback moment so the app stays quiet and predictable.
 * The asset is fetched once and decoded into a cached Web Audio buffer.
 * No background music lives here.
 */

const SOURCE = "/sounds/click.wav";
const THROTTLE_MS = 100;

const ENABLED_KEY = "birre-sound-effects";
const LEGACY_KEY = "birre-nav-sound";
const VOLUME_KEY = "birre-sound-effects-volume";
const DEFAULT_ENABLED = true;
const DEFAULT_VOLUME = 60;

type AudioContextConstructor = typeof AudioContext;

let context: AudioContext | null = null;
let masterGain: GainNode | null = null;
let preloadPromise: Promise<void> | null = null;
let buffer: AudioBuffer | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let lastPlayed = 0;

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
  if (!enabled && activeSource) {
    try {
      activeSource.stop();
    } catch {
      // Already ended.
    }
    activeSource = null;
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
 * Starts fetching and decoding the effect. Safe to call on mount: a suspended
 * context can still decode, and playback is unlocked by a later user gesture.
 */
export function preloadSounds(): void {
  if (typeof window === "undefined" || preloadPromise) return;
  const audio = getContext();
  if (!audio) return;
  preloadPromise = (async () => {
    try {
      const response = await fetch(SOURCE);
      if (!response.ok) return;
      buffer = await decode(audio, await response.arrayBuffer());
    } catch {
      // A missing or undecodable asset simply leaves the UI silent.
    }
  })();
}

/** Must be called inside a user gesture so iOS unlocks audio playback. */
export function resumeSoundContext(): void {
  const audio = getContext();
  if (audio && audio.state === "suspended") void audio.resume().catch(() => {});
}

/** Plays the tick. Never throws and never blocks the underlying interaction. */
export function playSound(): void {
  if (!getSoundEnabledSnapshot()) return;
  if (typeof document !== "undefined" && document.hidden) return;

  const audio = getContext();
  if (!audio || !masterGain) return;
  if (audio.state === "suspended") void audio.resume().catch(() => {});

  const now = Date.now();
  if (now - lastPlayed < THROTTLE_MS) return;
  if (!buffer) return;

  try {
    if (activeSource) {
      try {
        activeSource.stop();
      } catch {
        // Already ended.
      }
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(masterGain);
    source.onended = () => {
      if (activeSource === source) activeSource = null;
    };
    source.start();
    activeSource = source;
    lastPlayed = now;
  } catch {
    // Playback must never interfere with the interaction that triggered it.
  }
}
