-- Birre Calde — photo proof is mandatory for weekly team challenge evidence
--
-- Every head-to-head contribution and every within-team result must carry a
-- photo stored in the private challenge-proof bucket. The note is optional in
-- both cases. Existing rows keep their history: only new submissions are
-- checked against the new rule.
--
-- Security: proof paths are validated by shape and by checking the object
-- actually exists in the private bucket. A client cannot register a path it
-- did not upload, and the team still comes from the week assignment.

-- ---------------------------------------------------------------------------
-- Head-to-head contributions carry a proof image
-- ---------------------------------------------------------------------------

alter table public.team_challenge_contributions
  add column proof_path text,
  add constraint team_challenge_contributions_proof check (
    proof_path is null
    or proof_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

-- The added argument changes the signature, so the old overload is dropped.
drop function if exists public.submit_team_contribution(uuid, numeric, text);

create or replace function public.submit_team_contribution(
  p_team_week_id uuid,
  p_value numeric,
  p_note text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_week public.team_weeks%rowtype;
  v_team public.team_name;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_proof text := nullif(btrim(coalesce(p_proof_path, '')), '');
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select week.*
  into v_week
  from public.team_weeks week
  where week.id = p_team_week_id
  for update;

  if v_week.id is null then
    raise exception 'Team week not found' using errcode = '22023';
  end if;

  if v_week.status <> 'open' or now() >= v_week.ends_at then
    raise exception 'Team week is closed' using errcode = '55000';
  end if;

  if not exists (
    select 1 from public.team_week_challenges challenge
    where challenge.team_week_id = p_team_week_id
      and challenge.kind = 'head_to_head'
  ) then
    raise exception 'No head-to-head challenge this week' using errcode = '22023';
  end if;

  -- The team comes from the assignment, never from the client.
  select assignment.team
  into v_team
  from public.team_assignments assignment
  where assignment.team_week_id = p_team_week_id
    and assignment.user_id = v_user;

  if v_team is null then
    raise exception 'Member is not assigned to this team week'
      using errcode = '42501';
  end if;

  if p_value is null or p_value <= 0 then
    raise exception 'A contribution must be a positive number'
      using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'A note must be at most 500 characters' using errcode = '22023';
  end if;

  if v_proof is null then
    raise exception 'Photo proof is required' using errcode = '22023';
  end if;

  if v_proof !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid proof path' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from storage.objects object
    where object.bucket_id = 'challenge-proof'
      and object.name = v_proof
  ) then
    raise exception 'Proof image not found' using errcode = '22023';
  end if;

  insert into public.team_challenge_contributions (
    team_week_id, team, user_id, value, note, proof_path
  )
  values (p_team_week_id, v_team, v_user, p_value, v_note, v_proof);
end;
$$;

revoke all on function public.submit_team_contribution(uuid, numeric, text, text) from public;
grant execute on function public.submit_team_contribution(uuid, numeric, text, text) to authenticated;

-- The review queue shows the photo the Administrator has to check. The return
-- type changes, so the old function is dropped first.
drop function if exists public.list_team_contribution_reviews();

create or replace function public.list_team_contribution_reviews()
returns table(
  contribution_id uuid,
  team_week_id uuid,
  team public.team_name,
  display_name text,
  value numeric,
  note text,
  proof_path text,
  created_at timestamptz,
  week_ends_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  return query
  select
    contribution.id,
    contribution.team_week_id,
    contribution.team,
    coalesce(profile.display_name, 'Membro'),
    contribution.value,
    contribution.note,
    contribution.proof_path,
    contribution.created_at,
    week.ends_at
  from public.team_challenge_contributions contribution
  join public.team_weeks week on week.id = contribution.team_week_id
  left join public.profiles profile on profile.id = contribution.user_id
  where contribution.review_status = 'pending'
  order by week.ends_at, contribution.created_at;
end;
$$;

revoke all on function public.list_team_contribution_reviews() from public;
grant execute on function public.list_team_contribution_reviews() to authenticated;

-- Members see their own contribution history, including the proof they sent.
create or replace function public.get_team_progress(p_team_week_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'birre', coalesce((
      select sum(contribution.value)
      from public.team_challenge_contributions contribution
      where contribution.team_week_id = p_team_week_id
        and contribution.team = 'birre'
        and contribution.review_status = 'approved'
    ), 0),
    'salsicce', coalesce((
      select sum(contribution.value)
      from public.team_challenge_contributions contribution
      where contribution.team_week_id = p_team_week_id
        and contribution.team = 'salsicce'
        and contribution.review_status = 'approved'
    ), 0),
    'myContributions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', contribution.id,
          'value', contribution.value,
          'note', contribution.note,
          'proofPath', contribution.proof_path,
          'status', contribution.review_status,
          'reviewNote', contribution.review_note
        )
        order by contribution.created_at desc
      )
      from public.team_challenge_contributions contribution
      where contribution.team_week_id = p_team_week_id
        and contribution.user_id = v_user
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_team_progress(uuid) from public;
grant execute on function public.get_team_progress(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Within-team results require a photo whatever the challenge evidence rule
-- ---------------------------------------------------------------------------

create or replace function public.submit_team_result(
  p_team_week_id uuid,
  p_kind public.team_challenge_type,
  p_result_value numeric,
  p_note text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_week public.team_weeks%rowtype;
  v_challenge public.team_week_challenges%rowtype;
  v_existing public.team_challenge_submissions%rowtype;
  v_team public.team_name;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_proof text := nullif(btrim(coalesce(p_proof_path, '')), '');
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select week.*
  into v_week
  from public.team_weeks week
  where week.id = p_team_week_id;

  if v_week.id is null then
    raise exception 'Team week not found' using errcode = '22023';
  end if;

  if v_week.status <> 'open' or now() >= v_week.ends_at then
    raise exception 'Team week is closed' using errcode = '55000';
  end if;

  -- The team comes from the week assignment, never from the client.
  select assignment.team
  into v_team
  from public.team_assignments assignment
  where assignment.team_week_id = p_team_week_id
    and assignment.user_id = v_user;

  if v_team is null then
    raise exception 'Member is not assigned to this team week'
      using errcode = '42501';
  end if;

  select challenge.*
  into v_challenge
  from public.team_week_challenges challenge
  where challenge.team_week_id = p_team_week_id
    and challenge.kind = p_kind;

  if v_challenge.team_week_id is null then
    raise exception 'Team challenge not found' using errcode = '22023';
  end if;

  select submission.*
  into v_existing
  from public.team_challenge_submissions submission
  where submission.team_week_id = p_team_week_id
    and submission.kind = p_kind
    and submission.team = v_team;

  if v_existing.review_status = 'approved' then
    raise exception 'Team result already approved' using errcode = '22023';
  end if;

  if v_challenge.evidence = 'numeric_result' and p_result_value is null then
    raise exception 'A numeric result is required' using errcode = '22023';
  end if;

  if p_result_value is not null and p_result_value < 0 then
    raise exception 'A result cannot be negative' using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Proof text must be at most 500 characters' using errcode = '22023';
  end if;

  if v_proof is null then
    raise exception 'Photo proof is required' using errcode = '22023';
  end if;

  if v_proof !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid proof path' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from storage.objects object
    where object.bucket_id = 'challenge-proof'
      and object.name = v_proof
  ) then
    raise exception 'Proof image not found' using errcode = '22023';
  end if;

  insert into public.team_challenge_submissions (
    team_week_id, kind, team, submitted_by, result_value, note, proof_path, review_status
  )
  values (
    p_team_week_id, p_kind, v_team, v_user, p_result_value, v_note, v_proof, 'pending'
  )
  on conflict (team_week_id, kind, team) do update
  set submitted_by = excluded.submitted_by,
      result_value = excluded.result_value,
      note = excluded.note,
      proof_path = excluded.proof_path,
      review_status = 'pending',
      reviewed_by = null,
      reviewed_at = null,
      review_note = null,
      updated_at = now();
end;
$$;

revoke all on function public.submit_team_result(uuid, public.team_challenge_type, numeric, text, text) from public;
grant execute on function public.submit_team_result(uuid, public.team_challenge_type, numeric, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Proof retention covers both submissions and contributions
-- ---------------------------------------------------------------------------

create or replace function public.list_expired_team_proof()
returns table(proof_path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return query
  select submission.proof_path
  from public.team_challenge_submissions submission
  join public.team_weeks week on week.id = submission.team_week_id
  where submission.proof_path is not null
    and week.ends_at + interval '30 days' <= now()
  union all
  select contribution.proof_path
  from public.team_challenge_contributions contribution
  join public.team_weeks week on week.id = contribution.team_week_id
  where contribution.proof_path is not null
    and week.ends_at + interval '30 days' <= now();
end;
$$;

revoke all on function public.list_expired_team_proof() from public;
grant execute on function public.list_expired_team_proof() to authenticated;

create or replace function public.mark_team_proof_deleted(p_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_paths is null or coalesce(array_length(p_paths, 1), 0) = 0 then
    return;
  end if;

  update public.team_challenge_submissions submission
  set proof_path = null
  where submission.proof_path = any(p_paths)
    and exists (
      select 1
      from public.team_weeks week
      where week.id = submission.team_week_id
        and week.ends_at + interval '30 days' <= now()
    );

  update public.team_challenge_contributions contribution
  set proof_path = null
  where contribution.proof_path = any(p_paths)
    and exists (
      select 1
      from public.team_weeks week
      where week.id = contribution.team_week_id
        and week.ends_at + interval '30 days' <= now()
    );
end;
$$;

revoke all on function public.mark_team_proof_deleted(text[]) from public;
grant execute on function public.mark_team_proof_deleted(text[]) to authenticated;
