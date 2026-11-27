/** Browser-local preference for optional background music. */
export const MUSIC_KEY = "birre-background-music";
const MUSIC_VOLUME_KEY = "birre-background-music-volume";
const MUSIC_SRC = "/birre-theme.mp3";
const DEFAULT_VOLUME = 35;

type AudioContextConstructor = typeof AudioContext;

let audioContext: AudioContext | null = null;
let gainNode: GainNode | null = null;
let mediaSource: MediaElementAudioSourceNode | null = null;

/** Music is off until the member switches it on in Profilo → Impostazioni. */
export function readMusic(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUSIC_KEY) === "on";
  } catch {
    return false;
  }
}

function writeMusic(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUSIC_KEY, enabled ? "on" : "off");
  } catch {
    // Storage can be blocked; the preference simply won't persist.
  }
}

function readMusicVolume(): number {
  if (typeof window === "undefined") return DEFAULT_VOLUME;
  try {
    const stored = window.localStorage.getItem(MUSIC_VOLUME_KEY);
    if (stored === null) return DEFAULT_VOLUME;
    const parsed = Number(stored);
    if (!Number.isFinite(parsed)) return DEFAULT_VOLUME;
    return Math.min(100, Math.max(0, Math.round(parsed)));
  } catch {
    return DEFAULT_VOLUME;
  }
}

const listeners = new Set<() => void>();
const volumeListeners = new Set<() => void>();
let cached: boolean | null = null;
let cachedVolume: number | null = null;
let player: HTMLAudioElement | null = null;

/** Applies the volume through Web Audio when available, else via the element. */
function applyMusicVolume(): void {
  const volume = getMusicVolumeSnapshot() / 100;
  if (gainNode && audioContext) {
    // Once routed through Web Audio, the element's own volume is bypassed; keep
    // it at unity so the two controls do not multiply each other.
    if (player) player.volume = 1;
    try {
      gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
    } catch {
      gainNode.gain.value = volume;
    }
  } else if (player) {
    // Fallback for browsers without Web Audio: ignored by iOS Safari.
    player.volume = volume;
  }
}

/** Routes the shared player through a gain node so volume works on iOS too. */
function ensureVolumeControl(audio: HTMLAudioElement): void {
  if (typeof window === "undefined" || mediaSource) return;
  const AudioCtor: AudioContextConstructor | undefined =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!AudioCtor) return;
  try {
    audioContext ??= new AudioCtor();
    gainNode ??= audioContext.createGain();
    gainNode.connect(audioContext.destination);
    mediaSource = audioContext.createMediaElementSource(audio);
    mediaSource.connect(gainNode);
    applyMusicVolume();
  } catch {
    // Keep the plain element fallback if the audio graph cannot be created.
  }
}

/** One looping audio element shared by the toggle and the layout. */
export function getMusicPlayer(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!player) {
    player = new Audio(MUSIC_SRC);
    player.loop = true;
    player.preload = "auto";
    ensureVolumeControl(player);
    applyMusicVolume();
  }
  return player;
}

export function subscribeMusic(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMusicSnapshot(): boolean {
  cached ??= readMusic();
  return cached;
}

export function getMusicServerSnapshot(): boolean {
  return false;
}

export function subscribeMusicVolume(listener: () => void): () => void {
  volumeListeners.add(listener);
  return () => {
    volumeListeners.delete(listener);
  };
}

export function getMusicVolumeSnapshot(): number {
  cachedVolume ??= readMusicVolume();
  return cachedVolume;
}

export function getMusicVolumeServerSnapshot(): number {
  return DEFAULT_VOLUME;
}

/** Must be called inside a user gesture so iOS unlocks audio playback. */
export function resumeMusicContext(): void {
  if (audioContext && audioContext.state === "suspended") {
    void audioContext.resume().catch(() => {});
  }
}

/** Updates the persistent player immediately, even while music is switched off. */
export function setMusicVolume(volume: number): void {
  const clamped = Math.min(100, Math.max(0, Math.round(volume)));
  cachedVolume = clamped;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MUSIC_VOLUME_KEY, String(clamped));
    }
  } catch {
    // Storage can be blocked; the preference simply won't persist.
  }
  resumeMusicContext();
  applyMusicVolume();
  volumeListeners.forEach((listener) => listener());
}

/**
 * Call from the toggle's change handler: play() must happen in the same user
 * gesture or the browser will block it.
 */
export function setMusicEnabled(enabled: boolean): void {
  cached = enabled;
  writeMusic(enabled);
  listeners.forEach((listener) => listener());

  const audio = getMusicPlayer();
  if (!audio) return;
  if (enabled) {
    resumeMusicContext();
    void audio.play().catch(() => {
      // Autoplay can be blocked, or the optional audio file may be missing.
    });
  } else {
    audio.pause();
  }
}
