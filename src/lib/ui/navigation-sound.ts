/** Local preference for the subtle click played on navigation taps. */
export const NAV_SOUND_KEY = "birre-nav-sound";

/** Sound is on by default; people can mute it in Profilo → Impostazioni. */
export function readNavSound(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(NAV_SOUND_KEY) !== "off";
  } catch {
    // Storage can be blocked (private mode); keep the default.
    return true;
  }
}

export function writeNavSound(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NAV_SOUND_KEY, enabled ? "on" : "off");
  } catch {
    // Ignore: the preference simply won't persist.
  }
}

/** A tiny external store so the toggle and nav clicks share one preference. */
const listeners = new Set<() => void>();
let cached: boolean | null = null;

export function subscribeNavSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNavSoundSnapshot(): boolean {
  cached ??= readNavSound();
  return cached;
}

export function getNavSoundServerSnapshot(): boolean {
  return true;
}

export function setNavSound(enabled: boolean): void {
  cached = enabled;
  writeNavSound(enabled);
  listeners.forEach((listener) => listener());
}

type AudioContextConstructor = typeof AudioContext;

let sharedContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (!readNavSound() || typeof window === "undefined") return null;

  const AudioCtor: AudioContextConstructor | undefined =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!AudioCtor) return null;

  sharedContext ??= new AudioCtor();
  const context = sharedContext;
  if (context.state === "suspended") void context.resume();
  return context;
}

function blip(
  context: AudioContext,
  start: number,
  frequency: number,
  duration: number,
  volume: number,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "square";
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.8, start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

/** A short, soft synthesized tick. Safe to call on every nav click. */
export function playNavClick(): void {
  const context = getAudioContext();
  if (!context) return;

  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(660, now);
  oscillator.frequency.exponentialRampToValueAtTime(420, now + 0.05);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.07, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.09);
}

/** A two-step mechanical click for the Impostazioni link. */
export function playSettingsClick(): void {
  const context = getAudioContext();
  if (!context) return;

  const now = context.currentTime;
  blip(context, now, 1180, 0.022, 0.05);
  blip(context, now + 0.055, 760, 0.035, 0.04);
}
