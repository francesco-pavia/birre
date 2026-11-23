import "server-only";

import type {
  ChallengeEvidence,
  ChallengeForm,
  ChallengeReviewStatus,
  DailyActivityKind,
  Json,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import {
  signChallengeProofUrl,
  signDailyPhotoUrl,
  sweepExpiredChallengeProof,
  sweepExpiredDailyPhotos,
  sweepExpiredTeamProof,
} from "./photos";

export type DailyPollOption = {
  index: number;
  label: string;
  votes: number;
};

export type DailyChallengeSpec = {
  form: ChallengeForm;
  evidence: ChallengeEvidence;
  objective: string;
  unit: string | null;
  target: number | null;
  reward: number;
};

export type DailySubmission = {
  value: number | null;
  note: string | null;
  proofPath: string | null;
  proofUrl: string | null;
  status: ChallengeReviewStatus;
  reviewNote: string | null;
};

export type DailyActivityView = {
  id: string;
  date: string;
  kind: DailyActivityKind;
  title: string;
  status: "open" | "closed";
  opensAt: string;
  closesAt: string;
  eligible: number;
  totalVotes: number;
  myOption: number | null;
  myPoints: number;
  winner: number | null;
  options: DailyPollOption[];
  photoPath: string | null;
  photoUrl: string | null;
  myGuessMonth: number | null;
  myGuessYear: number | null;
  answerMonth: number | null;
  answerYear: number | null;
  correctCount: number | null;
  challenge: DailyChallengeSpec | null;
  mySubmission: DailySubmission | null;
  completedCount: number | null;
};

function asRecord(value: Json | undefined): Record<string, Json | undefined> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function asNumber(value: Json | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: Json | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function parseOptions(value: Json | undefined): DailyPollOption[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    const record = asRecord(entry);
    if (!record) return [];

    const index = asNumber(record.index);
    const label = asString(record.label);
    if (index === null || label === null) return [];

    return [{ index, label, votes: asNumber(record.votes) ?? 0 }];
  });
}

function parseChallenge(value: Json | undefined): DailyChallengeSpec | null {
  const record = asRecord(value);
  if (!record) return null;

  const form = asString(record.form);
  const evidence = asString(record.evidence);
  const objective = asString(record.objective);
  const reward = asNumber(record.reward);

  if (
    (form !== "numeric" && form !== "task") ||
    (evidence !== "numeric_result" && evidence !== "proof") ||
    !objective ||
    reward === null
  ) {
    return null;
  }

  return {
    form,
    evidence,
    objective,
    unit: asString(record.unit),
    target: asNumber(record.target),
    reward,
  };
}

function parseSubmission(value: Json | undefined): DailySubmission | null {
  const record = asRecord(value);
  if (!record) return null;

  const status = asString(record.status);
  if (status !== "pending" && status !== "approved" && status !== "rejected") {
    return null;
  }

  return {
    value: asNumber(record.value),
    note: asString(record.note),
    proofPath: asString(record.proofPath),
    proofUrl: null,
    status,
    reviewNote: asString(record.reviewNote),
  };
}

function toActivityView(value: Json | null): DailyActivityView | null {
  const record = asRecord(value ?? undefined);
  if (!record) return null;

  const id = asString(record.id);
  const title = asString(record.title);
  const kind = asString(record.kind);
  const status = asString(record.status);
  const opensAt = asString(record.opensAt);
  const closesAt = asString(record.closesAt);
  const date = asString(record.date);

  if (
    !id ||
    !title ||
    !date ||
    !opensAt ||
    !closesAt ||
    (kind !== "photo" && kind !== "poll" && kind !== "custom") ||
    (status !== "open" && status !== "closed")
  ) {
    return null;
  }

  return {
    id,
    date,
    kind,
    title,
    status,
    opensAt,
    closesAt,
    eligible: asNumber(record.eligible) ?? 0,
    totalVotes: asNumber(record.totalVotes) ?? 0,
    myOption: asNumber(record.myOption),
    myPoints: asNumber(record.myPoints) ?? 0,
    winner: asNumber(record.winner),
    options: parseOptions(record.options),
    photoPath: asString(record.photoPath),
    photoUrl: null,
    myGuessMonth: asNumber(record.myGuessMonth),
    myGuessYear: asNumber(record.myGuessYear),
    answerMonth: asNumber(record.answerMonth),
    answerYear: asNumber(record.answerYear),
    correctCount: asNumber(record.correctCount),
    challenge: parseChallenge(record.challenge),
    mySubmission: parseSubmission(record.mySubmission),
    completedCount: asNumber(record.completedCount),
  };
}

/**
 * Today's shared activity in the group timezone. The database closes expired
 * activities and draws a new one on demand, so this is safe to call on every
 * page load. Expired images are cleaned up here too, lazily, so no scheduler is
 * required for the 30-day retention rule.
 */
export async function getDailyActivity(): Promise<DailyActivityView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_daily_activity", {
    p_date: null,
  });

  if (error) throw new Error(error.message);

  const activity = toActivityView(data);
  if (!activity) return null;

  try {
    await sweepExpiredDailyPhotos(supabase);
    await sweepExpiredChallengeProof(supabase);
    await sweepExpiredTeamProof(supabase);
  } catch (cleanupError) {
    // Retention cleanup must never break the page; it retries on the next load.
    console.error("[daily] image retention sweep failed", {
      message: cleanupError instanceof Error ? cleanupError.message : "unknown",
    });
  }

  if (activity.photoPath) {
    activity.photoUrl = await signDailyPhotoUrl(activity.photoPath);
  }

  if (activity.mySubmission?.proofPath) {
    activity.mySubmission.proofUrl = await signChallengeProofUrl(
      activity.mySubmission.proofPath,
    );
  }

  return activity;
}
