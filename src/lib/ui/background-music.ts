/** Browser-local preference for optional background music. */
export const MUSIC_KEY = "birre-background-music";
const MUSIC_SRC = "/birre-theme.mp3";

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

const listeners = new Set<() => void>();
let cached: boolean | null = null;
let player: HTMLAudioElement | null = null;

/** One looping audio element shared by the toggle and the layout. */
export function getMusicPlayer(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!player) {
    player = new Audio(MUSIC_SRC);
    player.loop = true;
    player.preload = "auto";
    player.volume = 0.35;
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
