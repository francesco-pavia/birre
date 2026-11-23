import "server-only";

import type {
  ChallengeEvidence,
  ChallengeForm,
  ChallengeReviewStatus,
  TeamChallengeType,
  TeamName,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { signChallengeProofUrl } from "../daily/photos";

export type TeamSubmissionView = {
  team: TeamName;
  resultValue: number | null;
  note: string | null;
  proofUrl: string | null;
  status: ChallengeReviewStatus;
  reviewNote: string | null;
};

export type TeamChallengeDetail = {
  kind: TeamChallengeType;
  objective: string;
  form: ChallengeForm;
  evidence: ChallengeEvidence;
  unit: string | null;
  target: number | null;
  requireAllMembers: boolean;
  mySubmission: TeamSubmissionView | null;
};

export type TeamChallengesView = {
  weekId: string;
  startsAt: string;
  endsAt: string;
  status: "open" | "finalized";
  myTeam: TeamName | null;
  scores: Record<TeamName, number>;
  headToHead: TeamChallengeDetail | null;
  withinTeam: TeamChallengeDetail | null;
};

function toDetail(
  row: {
    kind: TeamChallengeType;
    objective: string;
    form: ChallengeForm;
    evidence: ChallengeEvidence;
    unit: string | null;
    target: number | null;
    require_all_members: boolean;
  },
  own:
    | {
        team: TeamName;
        result_value: number | null;
        note: string | null;
        proof_path: string | null;
        review_status: ChallengeReviewStatus;
        review_note: string | null;
      }
    | undefined,
  proofUrl: string | null,
): TeamChallengeDetail {
  return {
    kind: row.kind,
    objective: row.objective,
    form: row.form,
    evidence: row.evidence,
    unit: row.unit,
    target: row.target,
    requireAllMembers: row.require_all_members,
    mySubmission: own
      ? {
          team: own.team,
          resultValue: own.result_value,
          note: own.note,
          proofUrl,
          status: own.review_status,
          reviewNote: own.review_note,
        }
      : null,
  };
}

/** The current week's two team challenges, with the viewer's own contribution. */
export async function getTeamChallenges(): Promise<TeamChallengesView | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw new Error(userError.message);
  if (!user) throw new Error("Authentication required");

  const maintenance = await supabase.rpc("process_due_team_weeks");
  if (maintenance.error) throw new Error(maintenance.error.message);

  const { data: weekId, error: weekError } = await supabase.rpc("ensure_current_team_week");
  if (weekError) throw new Error(weekError.message);
  if (!weekId) return null;

  const [weekResult, assignmentResult, scoreResult, challengeResult, submissionResult] =
    await Promise.all([
      supabase
        .from("team_weeks")
        .select("id, starts_at, ends_at, status")
        .eq("id", weekId)
        .single(),
      supabase
        .from("team_assignments")
        .select("user_id, team")
        .eq("team_week_id", weekId),
      supabase.from("team_score_transactions").select("team, points").eq("team_week_id", weekId),
      supabase
        .from("team_week_challenges")
        .select(
          "kind, objective, form, evidence, unit, target, require_all_members, pool_entry_id",
        )
        .eq("team_week_id", weekId),
      supabase
        .from("team_challenge_submissions")
        .select("kind, team, result_value, note, proof_path, review_status, review_note")
        .eq("team_week_id", weekId),
    ]);

  if (weekResult.error) throw new Error(weekResult.error.message);
  if (assignmentResult.error) throw new Error(assignmentResult.error.message);
  if (scoreResult.error) throw new Error(scoreResult.error.message);
  if (challengeResult.error) throw new Error(challengeResult.error.message);
  if (submissionResult.error) throw new Error(submissionResult.error.message);

  const myTeam =
    assignmentResult.data.find((assignment) => assignment.user_id === user.id)?.team ?? null;

  const scores: Record<TeamName, number> = { birre: 0, salsicce: 0 };
  for (const score of scoreResult.data) scores[score.team] += score.points;

  const challenges = challengeResult.data ?? [];
  const submissions = submissionResult.data ?? [];

  async function detailFor(kind: TeamChallengeType) {
    const row = challenges.find((challenge) => challenge.kind === kind);
    if (!row) return null;

    const own = submissions.find((submission) => submission.kind === kind);
    const proofUrl = own?.proof_path ? await signChallengeProofUrl(own.proof_path) : null;
    return toDetail(row, own, proofUrl);
  }

  const [headToHead, withinTeam] = await Promise.all([
    detailFor("head_to_head"),
    detailFor("within_team"),
  ]);

  return {
    weekId,
    startsAt: weekResult.data.starts_at,
    endsAt: weekResult.data.ends_at,
    status: weekResult.data.status,
    myTeam,
    scores,
    headToHead,
    withinTeam,
  };
}
