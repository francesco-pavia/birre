import "server-only";

import type {
  ChallengeEvidence,
  ChallengeForm,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { signChallengeProofUrl } from "./photos";

export type PendingChallengeReview = {
  activityId: string;
  userId: string;
  displayName: string;
  activityDate: string;
  objective: string;
  reward: number;
  form: ChallengeForm;
  evidence: ChallengeEvidence;
  unit: string | null;
  target: number | null;
  submittedValue: number | null;
  submissionNote: string | null;
  proofUrl: string | null;
  submittedAt: string;
};

/** Completions waiting for an Administrator, oldest first. */
export async function getPendingChallengeReviews(): Promise<PendingChallengeReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_pending_challenge_reviews");

  if (error) throw new Error(error.message);

  return Promise.all(
    data.map(async (row) => ({
      activityId: row.activity_id,
      userId: row.user_id,
      displayName: row.display_name,
      activityDate: row.activity_date,
      objective: row.objective,
      reward: row.reward,
      form: row.form,
      evidence: row.evidence,
      unit: row.unit,
      target: row.target,
      submittedValue: row.submitted_value,
      submissionNote: row.submission_note,
      proofUrl: row.proof_path ? await signChallengeProofUrl(row.proof_path) : null,
      submittedAt: row.submitted_at,
    })),
  );
}
