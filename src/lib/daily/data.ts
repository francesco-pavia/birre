import "server-only";

import { cache } from "react";

import {
  legacyCaptions,
  normalizeCaptions,
  type MemeCaption,
} from "./meme-caption-types";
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
  signMemeSubmissionUrl,
  signMemeTemplateUrl,
  sweepExpiredChallengeProof,
  sweepExpiredDailyPhotos,
  sweepExpiredMemeSubmissions,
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

export type DailyMemeView = {
  id: string;
  path: string | null;
  url: string | null;
  topText: string | null;
  bottomText: string | null;
  captions: MemeCaption[];
  votes: number;
  authorName: string | null;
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
  answerDay: number | null;
  correctCount: number | null;
  challenge: DailyChallengeSpec | null;
  mySubmission: DailySubmission | null;
  completedCount: number | null;
  memeTemplatePath: string | null;
  memeTemplateUrl: string | null;
  memes: DailyMemeView[];
  myMemeId: string | null;
  myMemeVoteId: string | null;
  memeTotalVotes: number;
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

function parseMemes(value: Json | undefined): DailyMemeView[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    const record = asRecord(entry);
    const id = asString(record?.id);
    if (!record || !id) return [];

    return [{
      id,
      path: asString(record.path),
      url: null,
      topText: asString(record.topText),
      bottomText: asString(record.bottomText),
      captions: (() => {
        const parsed = normalizeCaptions(record.captions);
        return parsed.length > 0
          ? parsed
          : legacyCaptions(asString(record.topText), asString(record.bottomText));
      })(),
      votes: asNumber(record.votes) ?? 0,
      authorName: asString(record.authorName),
    }];
  });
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
    (kind !== "photo" && kind !== "poll" && kind !== "custom" && kind !== "meme") ||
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
    answerDay: asNumber(record.answerDay),
    correctCount: asNumber(record.correctCount),
    challenge: parseChallenge(record.challenge),
    mySubmission: parseSubmission(record.mySubmission),
    completedCount: asNumber(record.completedCount),
    memeTemplatePath: asString(record.memeTemplatePath),
    memeTemplateUrl: null,
    memes: parseMemes(record.memes),
    myMemeId: asString(record.myMemeId),
    myMemeVoteId: asString(record.myMemeVoteId),
    memeTotalVotes: asNumber(record.memeTotalVotes) ?? 0,
  };
}

const IMAGE_SWEEP_INTERVAL_MS = 60 * 60 * 1000;
let lastImageSweep = 0;

/**
 * Today's shared activity in the group timezone. The database closes expired
 * activities on demand. Image retention needs the Storage API, so it runs at
 * most once an hour per server process instead of on every navigation.
 */
async function loadDailyActivity(): Promise<DailyActivityView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_daily_activity", {
    p_date: null,
  });

  if (error) throw new Error(error.message);

  const activity = toActivityView(data);
  if (!activity) return null;

  if (Date.now() - lastImageSweep > IMAGE_SWEEP_INTERVAL_MS) {
    lastImageSweep = Date.now();
    try {
      await sweepExpiredDailyPhotos(supabase);
      await sweepExpiredChallengeProof(supabase);
      await sweepExpiredTeamProof(supabase);
      await sweepExpiredMemeSubmissions(supabase);
    } catch (cleanupError) {
      // Allow a retry on the next load if cleanup failed.
      lastImageSweep = 0;
      console.error("[daily] image retention sweep failed", {
        message: cleanupError instanceof Error ? cleanupError.message : "unknown",
      });
    }
  }

  if (activity.photoPath) {
    activity.photoUrl = await signDailyPhotoUrl(activity.photoPath);
  }

  if (activity.mySubmission?.proofPath) {
    activity.mySubmission.proofUrl = await signChallengeProofUrl(
      activity.mySubmission.proofPath,
    );
  }

  if (activity.memeTemplatePath) {
    activity.memeTemplateUrl = await signMemeTemplateUrl(activity.memeTemplatePath);
  }
  if (activity.memes.length > 0) {
    activity.memes = await Promise.all(
      activity.memes.map(async (meme) => ({
        ...meme,
        url: meme.path ? await signMemeSubmissionUrl(meme.path) : null,
      })),
    );
  }

  return activity;
}

export const getDailyActivity = cache(loadDailyActivity);
