import type { FortuneOutcome, Json } from "@/lib/supabase/database.types";
import type { FortuneResult } from "@/lib/fortune/types";

const OUTCOMES: FortuneOutcome[] = [
  "double",
  "jackpot",
  "plus50",
  "plus25",
  "plus10",
  "minus10",
  "minus25",
  "minus50",
  "half",
  "bankrupt",
];

export function isFortuneOutcome(value: unknown): value is FortuneOutcome {
  return typeof value === "string" && OUTCOMES.some((outcome) => outcome === value);
}

/** Defensive parser for the JSONB returned by the trusted spin RPC. */
export function parseFortuneResult(value: Json): FortuneResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.segmentIndex !== "number" ||
    !Number.isInteger(row.segmentIndex) ||
    row.segmentIndex < 0 ||
    row.segmentIndex > 9 ||
    !isFortuneOutcome(row.outcome) ||
    typeof row.probability !== "number" ||
    !Number.isFinite(row.probability) ||
    typeof row.balanceBefore !== "number" ||
    typeof row.balanceAfter !== "number" ||
    typeof row.delta !== "number" ||
    typeof row.spunAt !== "string" ||
    typeof row.nextSpinAt !== "string"
  ) {
    return null;
  }

  return {
    id: row.id,
    outcome: row.outcome,
    probability: row.probability,
    balanceBefore: row.balanceBefore,
    balanceAfter: row.balanceAfter,
    delta: row.delta,
    spunAt: row.spunAt,
    nextSpinAt: row.nextSpinAt,
    segmentIndex: row.segmentIndex,
  };
}
