/** Browser-local preference for optional background music. */
export const MUSIC_KEY = "birre-background-music";
const MUSIC_VOLUME_KEY = "birre-background-music-volume";
const MUSIC_SRC = "/birre-theme.mp3";
const DEFAULT_VOLUME = 35;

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

/** One looping audio element shared by the toggle and the layout. */
export function getMusicPlayer(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!player) {
    player = new Audio(MUSIC_SRC);
    player.loop = true;
    player.preload = "auto";
    player.volume = getMusicVolumeSnapshot() / 100;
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
  if (player) player.volume = clamped / 100;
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
    void audio.play().catch(() => {
      // Autoplay can be blocked, or the optional audio file may be missing.
    });
  } else {
    audio.pause();
  }
}
