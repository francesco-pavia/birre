/**
 * Development-only synchronization diagnostics. Data stays in browser memory;
 * it is never written to Supabase or cached by the service worker.
 */
export type AudioDiagnosticFailure = {
  kind: "fetch" | "decode" | "context" | "late" | "ended";
  message: string;
  at: number;
};

export type AudioDiagnostics = {
  roundId: string;
  clockOffsetMs: number;
  rttMs: number;
  fetchMs: number | null;
  decodeMs: number | null;
  scheduledEpochMs: number | null;
  scheduledContextWhen: number | null;
  bufferOffsetSeconds: number | null;
  bufferDurationSeconds: number | null;
  firstOutputContextTime: number | null;
  actualStartMs: number | null;
  lateStartMs: number | null;
  driftSamples: number[];
  resyncCount: number;
  endedAt: number | null;
  failures: AudioDiagnosticFailure[];
};

function empty(roundId: string): AudioDiagnostics {
  return {
    roundId,
    clockOffsetMs: 0,
    rttMs: 0,
    fetchMs: null,
    decodeMs: null,
    scheduledEpochMs: null,
    scheduledContextWhen: null,
    bufferOffsetSeconds: null,
    bufferDurationSeconds: null,
    firstOutputContextTime: null,
    actualStartMs: null,
    lateStartMs: null,
    driftSamples: [],
    resyncCount: 0,
    endedAt: null,
    failures: [],
  };
}

class DiagnosticsStore {
  private records = new Map<string, AudioDiagnostics>();

  get(roundId: string): AudioDiagnostics {
    let record = this.records.get(roundId);
    if (!record) {
      record = empty(roundId);
      this.records.set(roundId, record);
    }
    return record;
  }

  patch(roundId: string, patch: Partial<AudioDiagnostics>): AudioDiagnostics {
    const record = this.get(roundId);
    Object.assign(record, patch);
    return record;
  }

  fail(roundId: string, failure: AudioDiagnosticFailure): void {
    this.get(roundId).failures.push(failure);
  }

  export(): AudioDiagnostics[] {
    return [...this.records.values()].map((record) => ({
      ...record,
      driftSamples: [...record.driftSamples],
      failures: [...record.failures],
    }));
  }
}

export const birrevisionDiagnostics = new DiagnosticsStore();

export const diagnosticsEnabled =
  process.env.NEXT_PUBLIC_BIRREVISION_DEBUG === "1" ||
  (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("brv-debug"));

export function logDiagnostics(roundId: string): void {
  if (!diagnosticsEnabled) return;
  console.table([birrevisionDiagnostics.get(roundId)]);
}
