import "server-only";

import type {
  ChallengeEvidence,
  TeamChallengeType,
  TeamName,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { signChallengeProofUrl } from "../daily/photos";

export type PendingTeamContributionReview = {
  id: string;
  weekId: string;
  team: TeamName;
  displayName: string;
  value: number;
  note: string | null;
  proofUrl: string | null;
  createdAt: string;
  weekEndsAt: string;
};

/** Head-to-head contributions waiting for an Administrator. */
export async function getPendingTeamContributionReviews(): Promise<
  PendingTeamContributionReview[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_team_contribution_reviews");

  if (error) throw new Error(error.message);

  return Promise.all(
    data.map(async (row) => ({
      id: row.contribution_id,
      weekId: row.team_week_id,
      team: row.team,
      displayName: row.display_name,
      value: row.value,
      note: row.note,
      proofUrl: row.proof_path ? await signChallengeProofUrl(row.proof_path) : null,
      createdAt: row.created_at,
      weekEndsAt: row.week_ends_at,
    })),
  );
}
export type PendingTeamReview = {
  weekId: string;
  kind: TeamChallengeType;
  team: TeamName;
  displayName: string;
  objective: string;
  evidence: ChallengeEvidence;
  unit: string | null;
  target: number | null;
  requireAllMembers: boolean;
  resultValue: number | null;
  note: string | null;
  proofUrl: string | null;
  submittedAt: string;
  weekEndsAt: string;
};

/** Team results waiting for an Administrator, oldest deadline first. */
export async function getPendingTeamReviews(): Promise<PendingTeamReview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_team_challenge_reviews");

  if (error) throw new Error(error.message);

  return Promise.all(
    data.map(async (row) => ({
      weekId: row.team_week_id,
      kind: row.kind,
      team: row.team,
      displayName: row.display_name,
      objective: row.objective,
      evidence: row.evidence,
      unit: row.unit,
      target: row.target,
      requireAllMembers: row.require_all_members,
      resultValue: row.result_value,
      note: row.note,
      proofUrl: row.proof_path ? await signChallengeProofUrl(row.proof_path) : null,
      submittedAt: row.submitted_at,
      weekEndsAt: row.week_ends_at,
    })),
  );
}
