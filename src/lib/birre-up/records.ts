import type { BirreUpRecord, BirreUpSnapshot } from "./types";

const STORAGE_KEY = "birre-up-records-v1";

const EMPTY_RECORD: BirreUpRecord = {
  bestAltitude: 0,
  bestTimeMs: null,
  totalSalsicce: 0,
  runs: 0,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function loadBirreUpRecord(): BirreUpRecord {
  if (typeof window === "undefined") return EMPTY_RECORD;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_RECORD;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_RECORD;
    const value = parsed as Record<string, unknown>;
    return {
      bestAltitude: isFiniteNumber(value.bestAltitude) ? value.bestAltitude : 0,
      bestTimeMs: isFiniteNumber(value.bestTimeMs) ? value.bestTimeMs : null,
      totalSalsicce: isFiniteNumber(value.totalSalsicce) ? value.totalSalsicce : 0,
      runs: isFiniteNumber(value.runs) ? Math.floor(value.runs) : 0,
    };
  } catch {
    return EMPTY_RECORD;
  }
}

/** Stores a finished run locally. Returns the updated record and whether it is a new best. */
export function finishBirreUpRun(
  snapshot: BirreUpSnapshot,
): { record: BirreUpRecord; personalRecord: boolean } {
  const previous = loadBirreUpRecord();
  const personalRecord = snapshot.maxAltitude > previous.bestAltitude + 0.01;
  const record: BirreUpRecord = {
    bestAltitude: Math.max(previous.bestAltitude, snapshot.maxAltitude),
    bestTimeMs:
      personalRecord || previous.bestTimeMs === null
        ? Math.round(snapshot.elapsedMs)
        : previous.bestTimeMs,
    totalSalsicce: previous.totalSalsicce + snapshot.salsicce,
    runs: previous.runs + 1,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Private browsing or a full storage quota must not break the game.
  }
  return { record, personalRecord };
}
