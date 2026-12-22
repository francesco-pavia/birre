export type ClockSync = {
  offsetMs: number;
  rttMs: number;
  sampledAt: number;
};

let cached: ClockSync | null = null;

/**
 * Estimate the offset between the browser clock and the server clock using
 * the fastest of three probes. The smallest RTT sample gives the tightest
 * bound on the unknown one-way delay.
 */
export async function syncServerClock(force = false): Promise<ClockSync> {
  if (!force && cached && Date.now() - cached.sampledAt < 60_000) return cached;

  const samples: ClockSync[] = [];
  for (let index = 0; index < 3; index += 1) {
    const start = performance.now();
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 2500);
    try {
      const response = await fetch("/api/birrevision/time", {
        cache: "no-store",
        signal: abort.signal,
      });
      if (!response.ok) continue;
      const payload = (await response.json()) as { now?: number };
      if (typeof payload.now !== "number") continue;
      const rtt = performance.now() - start;
      const received = Date.now();
      samples.push({
        offsetMs: payload.now - (received - rtt / 2),
        rttMs: rtt,
        sampledAt: Date.now(),
      });
    } catch {
      // A failed or timed-out probe leaves the previous estimate in place.
    } finally {
      clearTimeout(timeout);
    }
  }

  if (samples.length > 0) {
    cached = samples.reduce((best, sample) => (sample.rttMs < best.rttMs ? sample : best));
    return cached;
  }
  return cached ?? { offsetMs: 0, rttMs: Number.POSITIVE_INFINITY, sampledAt: Date.now() };
}

export function serverNow(clock: ClockSync): number {
  return Date.now() + clock.offsetMs;
}

export function resetServerClock(): void {
  cached = null;
}
