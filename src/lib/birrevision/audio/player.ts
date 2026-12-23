import { serverNow, type ClockSync } from "./clock";
import { birrevisionDiagnostics, logDiagnostics } from "./diagnostics";

let context: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (context) return context;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  return context;
}

export async function resumeAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") await ctx.resume();
}

export function isAudioContextRunning(): boolean {
  return getAudioContext()?.state === "running";
}

export type LoadedClip = {
  buffer: AudioBuffer;
  fetchMs: number;
  decodeMs: number;
};

const bufferCache = new Map<string, AudioBuffer>();

export async function loadClip(url: string, roundId: string): Promise<LoadedClip> {
  const cached = bufferCache.get(url);
  if (cached) return { buffer: cached, fetchMs: 0, decodeMs: 0 };
  const ctx = getAudioContext();
  if (!ctx) {
    birrevisionDiagnostics.fail(roundId, {
      kind: "context",
      message: "Web Audio non disponibile",
      at: Date.now(),
    });
    throw new Error("Audio non disponibile su questo dispositivo.");
  }
  const fetchStart = performance.now();
  let audioUrl = url;
  // The opaque proxy path resolves to a fresh, short-lived provider URL;
  // audio itself is fetched directly from the CDN to avoid serverless lag.
  if (url.startsWith("/api/birrevision/clip/")) {
    const resolved = await fetch(url, { cache: "no-store" });
    if (!resolved.ok) {
      birrevisionDiagnostics.fail(roundId, {
        kind: "fetch",
        message: `Resolver HTTP ${resolved.status}`,
        at: Date.now(),
      });
      throw new Error("Impossibile risolvere l'audio del brano.");
    }
    const payload = (await resolved.json()) as { url?: string };
    if (!payload.url) {
      birrevisionDiagnostics.fail(roundId, {
        kind: "fetch",
        message: "Nessun URL audio restituito",
        at: Date.now(),
      });
      throw new Error("Impossibile caricare l'audio del brano.");
    }
    audioUrl = payload.url;
  }
  const response = await fetch(audioUrl, { cache: "no-store" });
  if (!response.ok) {
    birrevisionDiagnostics.fail(roundId, {
      kind: "fetch",
      message: `HTTP ${response.status}`,
      at: Date.now(),
    });
    throw new Error("Impossibile caricare l'audio del brano.");
  }
  const bytes = await response.arrayBuffer();
  const fetchMs = performance.now() - fetchStart;
  const decodeStart = performance.now();
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(bytes);
  } catch (error) {
    birrevisionDiagnostics.fail(roundId, {
      kind: "decode",
      message: error instanceof Error ? error.message : "decode failed",
      at: Date.now(),
    });
    throw new Error("Impossibile decodificare l'audio del brano.");
  }
  const decodeMs = performance.now() - decodeStart;
  bufferCache.set(url, buffer);
  birrevisionDiagnostics.patch(roundId, { fetchMs, decodeMs });
  return { buffer, fetchMs, decodeMs };
}

export type ScheduleOptions = {
  roundId: string;
  buffer: AudioBuffer;
  clock: ClockSync;
  startAtMs: number;
  offsetSeconds: number;
  durationSeconds: number;
  onEnded?: () => void;
};

export type PlaybackController = {
  stop: () => void;
  resync: () => void;
};

/**
 * Schedule the exact same buffer offset at an absolute server timestamp using
 * Web Audio's sample-accurate `start(when, offset, duration)`. A late or
 * backgrounded client seeks into the same clip at the current position rather
 * than starting a different clip or playing from the beginning.
 */
export function schedulePlayback(options: ScheduleOptions): PlaybackController | null {
  const ctx = getAudioContext();
  if (!ctx) {
    birrevisionDiagnostics.fail(options.roundId, {
      kind: "context",
      message: "Web Audio non disponibile",
      at: Date.now(),
    });
    return null;
  }

  const {
    roundId,
    buffer,
    clock,
    startAtMs,
    offsetSeconds,
    durationSeconds,
    onEnded,
  } = options;
  const duration = Math.min(durationSeconds, Math.max(buffer.duration - offsetSeconds, 0));
  if (duration <= 0) return null;

  birrevisionDiagnostics.patch(roundId, {
    clockOffsetMs: clock.offsetMs,
    rttMs: clock.rttMs,
    scheduledEpochMs: startAtMs,
    bufferOffsetSeconds: offsetSeconds,
    bufferDurationSeconds: duration,
  });

  let source: AudioBufferSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let outputContextTime: number | null = null;
  let detectTimer: ReturnType<typeof setInterval> | null = null;
  let driftTimer: ReturnType<typeof setInterval> | null = null;
  let ended = false;

  const disconnect = () => {
    try {
      source?.stop();
    } catch {
      // Already stopped.
    }
    source?.disconnect();
    analyser?.disconnect();
    source = null;
    analyser = null;
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    if (detectTimer) clearInterval(detectTimer);
    if (driftTimer) clearInterval(driftTimer);
    birrevisionDiagnostics.patch(roundId, { endedAt: Date.now() });
    onEnded?.();
  };

  const startAt = (when: number, offset: number) => {
    source = ctx.createBufferSource();
    source.buffer = buffer;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    analyser.connect(ctx.destination);
    birrevisionDiagnostics.patch(roundId, { scheduledContextWhen: when });
    source.onended = finish;
    source.start(when, offset, duration - Math.max(offset - offsetSeconds, 0));
  };

  const server = serverNow(clock);
  let when = ctx.currentTime + (startAtMs - server) / 1000;
  let offset = offsetSeconds;
  if (when < ctx.currentTime + 0.05) {
    const lateMs = Math.max(server - startAtMs, 0);
    birrevisionDiagnostics.patch(roundId, { lateStartMs: lateMs });
    birrevisionDiagnostics.fail(roundId, {
      kind: "late",
      message: `Playback started ${Math.round(lateMs)} ms late`,
      at: Date.now(),
    });
    offset = offsetSeconds + Math.min(lateMs / 1000, Math.max(duration - 0.05, 0));
    when = ctx.currentTime + 0.02;
  }
  startAt(when, offset);

  detectTimer = setInterval(() => {
    if (ended || !analyser || outputContextTime !== null) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    const audible = data.some((value) => Math.abs(value - 128) > 3);
    const timestamp = ctx.getOutputTimestamp?.();
    if (audible || ctx.currentTime > when + 0.25) {
      outputContextTime = timestamp?.contextTime ?? ctx.currentTime;
      birrevisionDiagnostics.patch(roundId, {
        firstOutputContextTime: outputContextTime,
        actualStartMs: Date.now() + clock.offsetMs,
      });
      logDiagnostics(roundId);
    }
  }, 25);

  driftTimer = setInterval(() => {
    if (ended || outputContextTime === null) return;
    const expectedElapsed = (serverNow(clock) - startAtMs) / 1000;
    if (expectedElapsed < 0 || expectedElapsed > duration) return;
    const actualElapsed = ctx.currentTime - outputContextTime;
    const driftMs = (actualElapsed - expectedElapsed) * 1000;
    birrevisionDiagnostics.patch(roundId, {
      driftSamples: [...birrevisionDiagnostics.get(roundId).driftSamples, driftMs],
    });
    if (Math.abs(driftMs) > 250) {
      disconnect();
      birrevisionDiagnostics.patch(roundId, {
        resyncCount: birrevisionDiagnostics.get(roundId).resyncCount + 1,
      });
      const seek = Math.min(
        Math.max(offsetSeconds + expectedElapsed, offsetSeconds),
        offsetSeconds + duration - 0.05,
      );
      startAt(ctx.currentTime + 0.02, seek);
    }
  }, 250);

  return {
    stop() {
      disconnect();
      finish();
    },
    resync() {
      if (ended) return;
      disconnect();
      birrevisionDiagnostics.patch(roundId, {
        resyncCount: birrevisionDiagnostics.get(roundId).resyncCount + 1,
      });
      const elapsed = Math.max((serverNow(clock) - startAtMs) / 1000, 0);
      const seek = Math.min(offsetSeconds + elapsed, offsetSeconds + duration - 0.05);
      startAt(ctx.currentTime + 0.02, seek);
    },
  };
}
