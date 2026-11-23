-- Birre Calde — custom daily challenge (Sfida del giorno)
--
-- A member proposes a challenge with a measurable objective and a reward of
-- 25, 50, or 100 Birre. When it is drawn, each member may submit one completion:
-- a numeric result or text/photo proof. Every completion is reviewed by an
-- Administrator, and only an approval pays the reward. A rejected member may
-- resubmit until the activity closes; an approval is final.
--
-- Security model:
--   * The reward amount is read from the activity snapshot, never the client.
--   * Only the Creator or an Administrator can review, and the award is keyed
--     by activity so a retry cannot pay twice.
--   * Proof images live in a private bucket with no client policies and are
--     deleted 30 days after the activity closes; the decision stays in history.

create type public.challenge_form as enum ('numeric', 'task');
create type public.challenge_evidence as enum ('numeric_result', 'proof');
create type public.challenge_review_status as enum ('pending', 'approved', 'rejected');

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('challenge-proof', 'challenge-proof', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.daily_pool_entries
  add column challenge_form public.challenge_form,
  add column challenge_evidence public.challenge_evidence,
  add column challenge_objective text,
  add column challenge_unit text,
  add column challenge_target numeric,
  add column challenge_reward integer;

alter table public.daily_pool_entries
  add constraint daily_pool_entries_challenge check (
    case
      when kind = 'custom' then
        challenge_form is not null
        and challenge_evidence is not null
        and challenge_objective is not null
        and char_length(btrim(challenge_objective)) between 5 and 140
        and challenge_reward in (25, 50, 100)
        and (
          (
            challenge_form = 'numeric'
            and challenge_unit is not null
            and char_length(btrim(challenge_unit)) between 1 and 20
            and challenge_target is not null
            and challenge_target > 0
          )
          or (
            challenge_form = 'task'
            and challenge_unit is null
            and challenge_target is null
          )
        )
      else challenge_form is null
        and challenge_evidence is null
        and challenge_objective is null
        and challenge_unit is null
        and challenge_target is null
        and challenge_reward is null
    end
  );

alter table public.daily_activities
  add column challenge_form public.challenge_form,
  add column challenge_evidence public.challenge_evidence,
  add column challenge_objective text,
  add column challenge_unit text,
  add column challenge_target numeric,
  add column challenge_reward integer;

alter table public.daily_activities
  add constraint daily_activities_challenge check (
    case
      when kind = 'custom' then
        challenge_form is not null
        and challenge_evidence is not null
        and challenge_objective is not null
        and challenge_reward in (25, 50, 100)
        and (
          (
            challenge_form = 'numeric'
            and challenge_unit is not null
            and challenge_target is not null
            and challenge_target > 0
          )
          or (
            challenge_form = 'task'
            and challenge_unit is null
            and challenge_target is null
          )
        )
      else challenge_form is null
        and challenge_evidence is null
        and challenge_objective is null
        and challenge_unit is null
        and challenge_target is null
        and challenge_reward is null
    end
  );

alter table public.daily_participations
  add column submitted_value numeric,
  add column submission_note text,
  add column proof_path text,
  add column review_status public.challenge_review_status,
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text;

alter table public.daily_participations
  add constraint daily_participations_submission check (
    (submission_note is null or char_length(submission_note) <= 500)
    and (review_note is null or char_length(review_note) <= 500)
    and (
      proof_path is null
      or proof_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    )
  );

alter table public.daily_participations
  add constraint daily_participations_review check (
    (
      review_status is null
      and reviewed_by is null
      and reviewed_at is null
      and review_note is null
    )
    or (review_status = 'pending' and reviewed_at is null)
    or (review_status in ('approved', 'rejected') and reviewed_at is not null)
  );

-- A participation holds a poll option, a photo guess, or a challenge
-- submission, never more than one of them.
alter table public.daily_participations
  drop constraint daily_participations_answer;

alter table public.daily_participations
  add constraint daily_participations_answer check (
    (
      option_index is not null
      and guess_month is null and guess_year is null
      and submitted_value is null and submission_note is null and proof_path is null
    )
    or (
      option_index is null
      and guess_month is not null and guess_month between 1 and 12
      and guess_year is not null and guess_year between 1900 and 2100
      and submitted_value is null and submission_note is null and proof_path is null
    )
    or (
      option_index is null
      and guess_month is null and guess_year is null
      and review_status is not null
    )
  );

-- ---------------------------------------------------------------------------
-- Draw
-- ---------------------------------------------------------------------------

create or replace function public.ensure_daily_activity()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := private.current_zurich_date();
  v_activity_id uuid;
  v_kinds public.daily_activity_kind[];
  v_kind public.daily_activity_kind;
  v_entry public.daily_pool_entries;
  v_eligible integer;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  perform private.close_due_daily_activities();

  select activity.id
  into v_activity_id
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity_id is not null then
    return v_activity_id;
  end if;

  -- Serialize the draw for this day so two requests cannot create two
  -- activities or spend two pool entries.
  perform pg_advisory_xact_lock(hashtext('birre:daily_activity'));

  select activity.id
  into v_activity_id
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity_id is not null then
    return v_activity_id;
  end if;

  select array_agg(distinct entry.kind)
  into v_kinds
  from public.daily_pool_entries entry
  where entry.status = 'active';

  if coalesce(array_length(v_kinds, 1), 0) = 0 then
    return null;
  end if;

  v_kind := v_kinds[1 + floor(random() * array_length(v_kinds, 1))::integer];
  v_entry := private.draw_pool_entry(v_kind);

  if v_entry.id is null then
    return null;
  end if;

  select count(*)::integer
  into v_eligible
  from public.memberships membership
  where membership.status = 'active';

  insert into public.daily_activities (
    activity_date,
    kind,
    pool_entry_id,
    title,
    options,
    photo_path,
    answer_month,
    answer_year,
    challenge_form,
    challenge_evidence,
    challenge_objective,
    challenge_unit,
    challenge_target,
    challenge_reward,
    opens_at,
    closes_at,
    eligible_member_count
  )
  values (
    v_date,
    v_entry.kind,
    v_entry.id,
    v_entry.title,
    v_entry.options,
    v_entry.photo_path,
    v_entry.answer_month,
    v_entry.answer_year,
    v_entry.challenge_form,
    v_entry.challenge_evidence,
    v_entry.challenge_objective,
    v_entry.challenge_unit,
    v_entry.challenge_target,
    v_entry.challenge_reward,
    private.zurich_day_start(v_date),
    private.zurich_day_start(v_date + 1),
    v_eligible
  )
  returning id into v_activity_id;

  return v_activity_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read payload
-- ---------------------------------------------------------------------------

create or replace function public.get_daily_activity(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_date date := coalesce(p_date, private.current_zurich_date());
  v_activity public.daily_activities;
  v_participation public.daily_participations;
  v_winner integer;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_date is null then
    perform public.ensure_daily_activity();
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity.id is null then
    return null;
  end if;

  select participation.*
  into v_participation
  from public.daily_participations participation
  where participation.activity_id = v_activity.id
    and participation.user_id = v_viewer;

  if v_activity.status = 'closed' and v_activity.kind = 'poll' then
    select case when count(*) = 1 then min(ranked.option_index) end
    into v_winner
    from (
      select
        participation.option_index,
        dense_rank() over (order by count(*) desc) as position
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.option_index is not null
      group by participation.option_index
    ) ranked
    where ranked.position = 1;
  end if;

  return jsonb_build_object(
    'id', v_activity.id,
    'date', v_activity.activity_date,
    'kind', v_activity.kind,
    'title', v_activity.title,
    'status', v_activity.status,
    'opensAt', v_activity.opens_at,
    'closesAt', v_activity.closes_at,
    'eligible', v_activity.eligible_member_count,
    'totalVotes', (
      select count(*)
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
    ),
    'myOption', v_participation.option_index,
    'myPoints', coalesce((
      select sum(transaction.amount)
      from public.point_transactions transaction
      where transaction.user_id = v_viewer
        and transaction.source_id = v_activity.id
    ), 0),
    'winner', v_winner,
    'options', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'index', opt.position - 1,
          'label', opt.label,
          'votes', coalesce(counted.votes, 0)
        )
        order by opt.position
      )
      from unnest(v_activity.options) with ordinality as opt(label, position)
      left join (
        select participation.option_index, count(*)::integer as votes
        from public.daily_participations participation
        where participation.activity_id = v_activity.id
          and participation.option_index is not null
        group by participation.option_index
      ) counted on counted.option_index = opt.position - 1
    ), '[]'::jsonb),
    'photoPath', v_activity.photo_path,
    'myGuessMonth', v_participation.guess_month,
    'myGuessYear', v_participation.guess_year,
    'answerMonth', case when v_activity.status = 'closed'
      then v_activity.answer_month end,
    'answerYear', case when v_activity.status = 'closed'
      then v_activity.answer_year end,
    'correctCount', case when v_activity.status = 'closed' then (
      select count(*)
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.guess_month = v_activity.answer_month
        and participation.guess_year = v_activity.answer_year
    ) end,
    'challenge', case when v_activity.kind = 'custom' then jsonb_build_object(
      'form', v_activity.challenge_form,
      'evidence', v_activity.challenge_evidence,
      'objective', v_activity.challenge_objective,
      'unit', v_activity.challenge_unit,
      'target', v_activity.challenge_target,
      'reward', v_activity.challenge_reward
    ) end,
    'mySubmission', case when v_participation.review_status is not null
      then jsonb_build_object(
        'value', v_participation.submitted_value,
        'note', v_participation.submission_note,
        'proofPath', v_participation.proof_path,
        'status', v_participation.review_status,
        'reviewNote', v_participation.review_note
      ) end,
    'completedCount', case when v_activity.kind = 'custom' then (
      select count(*)
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.review_status = 'approved'
    ) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Pool submission
-- ---------------------------------------------------------------------------

create or replace function public.submit_custom_challenge(
  p_form public.challenge_form,
  p_evidence public.challenge_evidence,
  p_objective text,
  p_unit text,
  p_target numeric,
  p_reward integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_objective text := btrim(coalesce(p_objective, ''));
  v_unit text := nullif(btrim(coalesce(p_unit, '')), '');
  v_entry_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_form is null or p_evidence is null then
    raise exception 'Challenge form and evidence are required' using errcode = '22023';
  end if;

  if char_length(v_objective) < 5 or char_length(v_objective) > 140 then
    raise exception 'Objective must be between 5 and 140 characters'
      using errcode = '22023';
  end if;

  if p_reward is null or p_reward not in (25, 50, 100) then
    raise exception 'Reward must be 25, 50, or 100 Birre' using errcode = '22023';
  end if;

  if p_form = 'numeric' then
    if v_unit is null or char_length(v_unit) > 20 then
      raise exception 'A numeric objective needs a unit of at most 20 characters'
        using errcode = '22023';
    end if;

    if p_target is null or p_target <= 0 then
      raise exception 'A numeric objective needs a positive target'
        using errcode = '22023';
    end if;
  elsif v_unit is not null or p_target is not null then
    raise exception 'A task objective cannot carry a unit or target'
      using errcode = '22023';
  end if;

  insert into public.daily_pool_entries (
    kind,
    created_by,
    title,
    challenge_form,
    challenge_evidence,
    challenge_objective,
    challenge_unit,
    challenge_target,
    challenge_reward
  )
  values (
    'custom',
    v_user,
    v_objective,
    p_form,
    p_evidence,
    v_objective,
    case when p_form = 'numeric' then v_unit end,
    case when p_form = 'numeric' then p_target end,
    p_reward
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_custom_challenge(
  public.challenge_form, public.challenge_evidence, text, text, numeric, integer
) from public;
grant execute on function public.submit_custom_challenge(
  public.challenge_form, public.challenge_evidence, text, text, numeric, integer
) to authenticated;

-- ---------------------------------------------------------------------------
-- Completion and review
-- ---------------------------------------------------------------------------

-- One official completion per member. A pending or rejected submission can be
-- replaced until the activity closes; an approved one is final. Nothing is
-- awarded here: an Administrator reviews every completion first.
create or replace function public.submit_daily_challenge(
  p_activity_id uuid,
  p_value numeric,
  p_note text,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_existing public.daily_participations;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_proof text := nullif(btrim(coalesce(p_proof_path, '')), '');
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null then
    raise exception 'Activity not found' using errcode = '22023';
  end if;

  if v_activity.kind <> 'custom' then
    raise exception 'Activity is not a challenge' using errcode = '22023';
  end if;

  if v_activity.status <> 'open'
    or now() < v_activity.opens_at
    or now() >= v_activity.closes_at
  then
    raise exception 'Challenge is closed' using errcode = '55000';
  end if;

  select participation.*
  into v_existing
  from public.daily_participations participation
  where participation.activity_id = p_activity_id
    and participation.user_id = v_user;

  if v_existing.review_status = 'approved' then
    raise exception 'Challenge already completed' using errcode = '22023';
  end if;

  if v_activity.challenge_evidence = 'numeric_result' and p_value is null then
    raise exception 'A numeric result is required' using errcode = '22023';
  end if;

  if p_value is not null and p_value < 0 then
    raise exception 'A result cannot be negative' using errcode = '22023';
  end if;

  if v_activity.challenge_evidence = 'proof' and v_note is null and v_proof is null then
    raise exception 'Text or photo proof is required' using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Proof text must be at most 500 characters' using errcode = '22023';
  end if;

  if v_proof is not null then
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
  end if;

  insert into public.daily_participations (
    activity_id,
    user_id,
    submitted_value,
    submission_note,
    proof_path,
    review_status
  )
  values (p_activity_id, v_user, p_value, v_note, v_proof, 'pending')
  on conflict (activity_id, user_id) do update
  set submitted_value = excluded.submitted_value,
      submission_note = excluded.submission_note,
      proof_path = excluded.proof_path,
      review_status = 'pending',
      reviewed_by = null,
      reviewed_at = null,
      review_note = null,
      updated_at = now();

  return public.get_daily_activity(v_activity.activity_date);
end;
$$;

revoke all on function public.submit_daily_challenge(uuid, numeric, text, text) from public;
grant execute on function public.submit_daily_challenge(uuid, numeric, text, text) to authenticated;

-- Administrator review. The reward comes from the activity snapshot and the
-- ledger key makes a repeated approval pay nothing extra. Review stays possible
-- after the activity closes, and the award lands in the month the activity ran.
create or replace function public.review_daily_challenge(
  p_activity_id uuid,
  p_user_id uuid,
  p_approved boolean,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_participation public.daily_participations;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_reviewer is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if p_approved is null then
    raise exception 'A review decision is required' using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Review note must be at most 500 characters' using errcode = '22023';
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id;

  if v_activity.id is null or v_activity.kind <> 'custom' then
    raise exception 'Challenge not found' using errcode = '22023';
  end if;

  select participation.*
  into v_participation
  from public.daily_participations participation
  where participation.activity_id = p_activity_id
    and participation.user_id = p_user_id
  for update;

  if v_participation.activity_id is null then
    raise exception 'Submission not found' using errcode = '22023';
  end if;

  if v_participation.review_status <> 'pending' then
    raise exception 'Submission already reviewed' using errcode = '22023';
  end if;

  update public.daily_participations
  set review_status = case when p_approved then 'approved' else 'rejected' end,
      reviewed_by = v_reviewer,
      reviewed_at = now(),
      review_note = v_note
  where activity_id = p_activity_id
    and user_id = p_user_id;

  if p_approved then
    perform private.record_point(
      p_user_id,
      v_activity.challenge_reward,
      'daily_custom_reward',
      p_activity_id,
      'Sfida del giorno',
      v_reviewer,
      private.zurich_month_start(v_activity.opens_at)
    );
  end if;
end;
$$;

revoke all on function public.review_daily_challenge(uuid, uuid, boolean, text) from public;
grant execute on function public.review_daily_challenge(uuid, uuid, boolean, text) to authenticated;

-- The review queue for the Admin panel.
create or replace function public.list_pending_challenge_reviews()
returns table(
  activity_id uuid,
  user_id uuid,
  display_name text,
  activity_date date,
  objective text,
  reward integer,
  form public.challenge_form,
  evidence public.challenge_evidence,
  unit text,
  target numeric,
  submitted_value numeric,
  submission_note text,
  proof_path text,
  submitted_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  return query
  select
    participation.activity_id,
    participation.user_id,
    coalesce(profile.display_name, 'Membro'),
    activity.activity_date,
    activity.challenge_objective,
    activity.challenge_reward,
    activity.challenge_form,
    activity.challenge_evidence,
    activity.challenge_unit,
    activity.challenge_target,
    participation.submitted_value,
    participation.submission_note,
    participation.proof_path,
    participation.updated_at
  from public.daily_participations participation
  join public.daily_activities activity on activity.id = participation.activity_id
  left join public.profiles profile on profile.id = participation.user_id
  where participation.review_status = 'pending'
  order by participation.updated_at;
end;
$$;

revoke all on function public.list_pending_challenge_reviews() from public;
grant execute on function public.list_pending_challenge_reviews() to authenticated;

-- ---------------------------------------------------------------------------
-- Proof retention
-- ---------------------------------------------------------------------------

create or replace function public.list_expired_challenge_proof()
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
  select participation.proof_path
  from public.daily_participations participation
  join public.daily_activities activity on activity.id = participation.activity_id
  where participation.proof_path is not null
    and activity.status = 'closed'
    and activity.closed_at + interval '30 days' <= now();
end;
$$;

revoke all on function public.list_expired_challenge_proof() from public;
grant execute on function public.list_expired_challenge_proof() to authenticated;

create or replace function public.mark_challenge_proof_deleted(p_paths text[])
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

  update public.daily_participations participation
  set proof_path = null
  where participation.proof_path = any(p_paths)
    and exists (
      select 1
      from public.daily_activities activity
      where activity.id = participation.activity_id
        and activity.status = 'closed'
        and activity.closed_at + interval '30 days' <= now()
    );
end;
$$;

revoke all on function public.mark_challenge_proof_deleted(text[]) from public;
grant execute on function public.mark_challenge_proof_deleted(text[]) to authenticated;
