-- Birre Calde — weekly team challenges
--
-- Each team week draws one head-to-head and one within-team challenge from
-- member-created pools. Teams submit one result each; an Administrator reviews
-- all evidence. Within-team approval immediately gives that team 200 points.
-- At week end the head-to-head winner gets 200 points (both teams when tied),
-- and the existing finalization distributes each team's full score to every
-- member assigned for that week.
--
-- Decisions applied:
--   * A missing head-to-head result counts as zero, so an explicit zero ties
--     with a missing result and both teams would receive the 200 points.
--   * Within-team challenges may require every assigned member to contribute;
--     the flag is shown to members and to the reviewer.
--   * Reviews must happen before the week ends. Once finalization starts, the
--     team ledger is closed, so accepting late evidence could not be paid out.
--
-- Security model: the caller's team is derived from the week assignment, never
-- from the client. Only the Creator or an Administrator can review. Points go
-- through the append-only team ledger with one award per team and challenge.

create type public.team_challenge_type as enum ('head_to_head', 'within_team');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.team_challenge_entries (
  id uuid primary key default gen_random_uuid(),
  kind public.team_challenge_type not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  objective text not null,
  form public.challenge_form not null,
  evidence public.challenge_evidence not null,
  unit text,
  target numeric,
  require_all_members boolean not null default false,
  status public.pool_entry_status not null default 'active',
  drawn_cycle integer,
  created_at timestamptz not null default now(),
  constraint team_challenge_entries_objective check (
    char_length(btrim(objective)) between 5 and 140
  ),
  constraint team_challenge_entries_unit check (
    unit is null or char_length(btrim(unit)) between 1 and 20
  ),
  constraint team_challenge_entries_target check (target is null or target > 0),
  constraint team_challenge_entries_shape check (
    case
      when kind = 'head_to_head' then
        form = 'numeric'
        and evidence = 'numeric_result'
        and unit is not null
        and target is null
        and require_all_members = false
      when kind = 'within_team' then
        (form <> 'numeric' or (unit is not null and target is not null))
        and (form <> 'task' or (unit is null and target is null))
      else false
    end
  )
);

create index team_challenge_entries_draw_idx
  on public.team_challenge_entries (kind, status, drawn_cycle);

create table public.team_challenge_state (
  kind public.team_challenge_type primary key,
  cycle integer not null default 1,
  constraint team_challenge_state_cycle check (cycle >= 1)
);

insert into public.team_challenge_state (kind)
values ('head_to_head'), ('within_team');

create table public.team_week_challenges (
  team_week_id uuid not null references public.team_weeks (id) on delete cascade,
  kind public.team_challenge_type not null,
  pool_entry_id uuid not null references public.team_challenge_entries (id),
  objective text not null,
  form public.challenge_form not null,
  evidence public.challenge_evidence not null,
  unit text,
  target numeric,
  require_all_members boolean not null default false,
  primary key (team_week_id, kind)
);

create table public.team_challenge_submissions (
  team_week_id uuid not null,
  kind public.team_challenge_type not null,
  team public.team_name not null,
  submitted_by uuid references auth.users (id) on delete set null,
  result_value numeric,
  note text,
  proof_path text,
  review_status public.challenge_review_status not null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_week_id, kind, team),
  foreign key (team_week_id, kind)
    references public.team_week_challenges (team_week_id, kind) on delete cascade,
  constraint team_challenge_submissions_value check (
    result_value is null or result_value >= 0
  ),
  constraint team_challenge_submissions_text check (
    (note is null or char_length(note) <= 500)
    and (review_note is null or char_length(review_note) <= 500)
  ),
  constraint team_challenge_submissions_proof check (
    proof_path is null
    or proof_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  ),
  constraint team_challenge_submissions_review check (
    (review_status = 'pending' and reviewed_at is null)
    or (review_status in ('approved', 'rejected') and reviewed_at is not null)
  )
);

create index team_challenge_submissions_review_idx
  on public.team_challenge_submissions (review_status, updated_at);

create trigger team_challenge_submissions_set_updated_at
  before update on public.team_challenge_submissions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Pool draw
-- ---------------------------------------------------------------------------

create or replace function private.draw_team_challenge_entry(
  p_kind public.team_challenge_type
)
returns public.team_challenge_entries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle integer;
  v_entry public.team_challenge_entries;
begin
  select state.cycle
  into v_cycle
  from public.team_challenge_state state
  where state.kind = p_kind
  for update;

  if v_cycle is null then
    raise exception 'Unknown team challenge kind' using errcode = '22023';
  end if;

  select entry.*
  into v_entry
  from public.team_challenge_entries entry
  where entry.kind = p_kind
    and entry.status = 'active'
    and coalesce(entry.drawn_cycle, 0) < v_cycle
  order by random()
  limit 1;

  if v_entry.id is null then
    update public.team_challenge_state
    set cycle = cycle + 1
    where kind = p_kind
    returning cycle into v_cycle;

    select entry.*
    into v_entry
    from public.team_challenge_entries entry
    where entry.kind = p_kind
      and entry.status = 'active'
    order by random()
    limit 1;
  end if;

  if v_entry.id is not null then
    update public.team_challenge_entries
    set drawn_cycle = v_cycle
    where id = v_entry.id;

    v_entry.drawn_cycle := v_cycle;
  end if;

  return v_entry;
end;
$$;

revoke all on function private.draw_team_challenge_entry(public.team_challenge_type) from public;
grant execute on function private.draw_team_challenge_entry(public.team_challenge_type) to service_role;

-- ---------------------------------------------------------------------------
-- Pool submission
-- ---------------------------------------------------------------------------

create or replace function public.submit_team_challenge(
  p_kind public.team_challenge_type,
  p_objective text,
  p_form public.challenge_form,
  p_evidence public.challenge_evidence,
  p_unit text,
  p_target numeric,
  p_require_all_members boolean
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
  v_require_all boolean := coalesce(p_require_all_members, false);
  v_entry_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_kind is null or p_form is null or p_evidence is null then
    raise exception 'Challenge kind, form, and evidence are required'
      using errcode = '22023';
  end if;

  if char_length(v_objective) < 5 or char_length(v_objective) > 140 then
    raise exception 'Objective must be between 5 and 140 characters'
      using errcode = '22023';
  end if;

  if p_kind = 'head_to_head' then
    if p_form <> 'numeric' then
      raise exception 'A head-to-head challenge needs a numeric objective'
        using errcode = '22023';
    end if;

    if p_evidence <> 'numeric_result' then
      raise exception 'A head-to-head challenge needs numeric results'
        using errcode = '22023';
    end if;
  end if;

  if p_form = 'numeric' then
    if v_unit is null or char_length(v_unit) > 20 then
      raise exception 'A numeric objective needs a unit of at most 20 characters'
        using errcode = '22023';
    end if;

    if p_kind = 'within_team' and (p_target is null or p_target <= 0) then
      raise exception 'A numeric within-team objective needs a positive target'
        using errcode = '22023';
    end if;
  elsif v_unit is not null or p_target is not null then
    raise exception 'A task objective cannot carry a unit or target'
      using errcode = '22023';
  end if;

  insert into public.team_challenge_entries (
    kind, created_by, objective, form, evidence, unit, target, require_all_members
  )
  values (
    p_kind, v_user, v_objective, p_form, p_evidence,
    case when p_form = 'numeric' then v_unit end,
    case when p_form = 'numeric' then p_target end,
    case when p_kind = 'within_team' then v_require_all else false end
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_team_challenge(
  public.team_challenge_type, text, public.challenge_form,
  public.challenge_evidence, text, numeric, boolean
) from public;
grant execute on function public.submit_team_challenge(
  public.team_challenge_type, text, public.challenge_form,
  public.challenge_evidence, text, numeric, boolean
) to authenticated;

-- ---------------------------------------------------------------------------
-- Weekly draw
-- ---------------------------------------------------------------------------

create or replace function public.ensure_current_team_week()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_kind public.team_challenge_type;
  v_entry public.team_challenge_entries;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  v_week_id := private.ensure_team_week(now());

  -- Serialize the draw so overlapping page loads cannot spend two entries.
  perform pg_advisory_xact_lock(hashtext('birre:team_challenge_draw'));

  for v_kind in select unnest(array['head_to_head'::public.team_challenge_type,
                                    'within_team'::public.team_challenge_type])
  loop
    if not exists (
      select 1
      from public.team_week_challenges challenge
      where challenge.team_week_id = v_week_id
        and challenge.kind = v_kind
    ) then
      v_entry := private.draw_team_challenge_entry(v_kind);

      if v_entry.id is not null then
        insert into public.team_week_challenges (
          team_week_id, kind, pool_entry_id, objective, form, evidence,
          unit, target, require_all_members
        )
        values (
          v_week_id, v_kind, v_entry.id, v_entry.objective, v_entry.form,
          v_entry.evidence, v_entry.unit, v_entry.target, v_entry.require_all_members
        )
        on conflict (team_week_id, kind) do nothing;
      end if;
    end if;
  end loop;

  return v_week_id;
end;
$$;

revoke all on function public.ensure_current_team_week() from public;
grant execute on function public.ensure_current_team_week() to authenticated;

-- ---------------------------------------------------------------------------
-- Team result submission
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

  if v_challenge.evidence = 'proof' and v_note is null and v_proof is null then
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
-- Review
-- ---------------------------------------------------------------------------

create or replace function public.list_team_challenge_reviews()
returns table(
  team_week_id uuid,
  kind public.team_challenge_type,
  team public.team_name,
  display_name text,
  objective text,
  evidence public.challenge_evidence,
  unit text,
  target numeric,
  require_all_members boolean,
  result_value numeric,
  note text,
  proof_path text,
  submitted_at timestamptz,
  week_ends_at timestamptz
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
    submission.team_week_id,
    submission.kind,
    submission.team,
    coalesce(profile.display_name, 'Membro'),
    challenge.objective,
    challenge.evidence,
    challenge.unit,
    challenge.target,
    challenge.require_all_members,
    submission.result_value,
    submission.note,
    submission.proof_path,
    submission.updated_at,
    week.ends_at
  from public.team_challenge_submissions submission
  join public.team_week_challenges challenge
    on challenge.team_week_id = submission.team_week_id
   and challenge.kind = submission.kind
  join public.team_weeks week on week.id = submission.team_week_id
  left join public.profiles profile on profile.id = submission.submitted_by
  where submission.review_status = 'pending'
  order by week.ends_at, submission.updated_at;
end;
$$;

revoke all on function public.list_team_challenge_reviews() from public;
grant execute on function public.list_team_challenge_reviews() to authenticated;

create or replace function public.review_team_challenge(
  p_team_week_id uuid,
  p_kind public.team_challenge_type,
  p_team public.team_name,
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
  v_week public.team_weeks%rowtype;
  v_challenge public.team_week_challenges%rowtype;
  v_submission public.team_challenge_submissions%rowtype;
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

  select week.*
  into v_week
  from public.team_weeks week
  where week.id = p_team_week_id;

  if v_week.id is null then
    raise exception 'Team week not found' using errcode = '22023';
  end if;

  -- Once the week is closed the team ledger is about to be finalized, so a
  -- late approval could never be distributed to the assigned members.
  if v_week.status <> 'open' or now() >= v_week.ends_at then
    raise exception 'Team week is closed' using errcode = '55000';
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
  into v_submission
  from public.team_challenge_submissions submission
  where submission.team_week_id = p_team_week_id
    and submission.kind = p_kind
    and submission.team = p_team
  for update;

  if v_submission.team_week_id is null then
    raise exception 'Team result not found' using errcode = '22023';
  end if;

  if v_submission.review_status <> 'pending' then
    raise exception 'Team result already reviewed' using errcode = '22023';
  end if;

  update public.team_challenge_submissions
  set review_status = case
        when p_approved then 'approved'::public.challenge_review_status
        else 'rejected'::public.challenge_review_status
      end,
      reviewed_by = v_reviewer,
      reviewed_at = now(),
      review_note = v_note
  where team_week_id = p_team_week_id
    and kind = p_kind
    and team = p_team;

  -- Within-team points are earned as soon as the team completes the challenge.
  -- Head-to-head points are computed at week end from both approved results.
  if p_approved and p_kind = 'within_team' then
    insert into public.team_score_transactions (
      team_week_id, team, points, reason, source_id, note
    )
    values (
      p_team_week_id, p_team, 200, 'within_team', v_challenge.pool_entry_id,
      'Sfida di squadra completata'
    )
    on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
  end if;
end;
$$;

revoke all on function public.review_team_challenge(uuid, public.team_challenge_type, public.team_name, boolean, text) from public;
grant execute on function public.review_team_challenge(uuid, public.team_challenge_type, public.team_name, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Week finalization with head-to-head points
-- ---------------------------------------------------------------------------

create or replace function private.finalize_team_week(
  p_week_id uuid,
  p_now timestamptz default now(),
  p_season_month date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.team_weeks%rowtype;
  v_challenge public.team_week_challenges%rowtype;
  v_birre integer;
  v_salsicce integer;
  v_birre_result numeric;
  v_salsicce_result numeric;
  v_season date;
  v_assignment record;
begin
  select *
  into v_week
  from public.team_weeks
  where id = p_week_id
  for update;

  if not found then
    raise exception 'Team week not found' using errcode = 'P0002';
  end if;

  if v_week.status = 'finalized' then
    return;
  end if;

  if v_week.ends_at > p_now then
    raise exception 'Team week has not ended' using errcode = '22023';
  end if;

  -- The scheduled distribution is Monday 00:00, when the week ends. Anchor the
  -- season to that instant so a late retry cannot move the reward to a later
  -- month.
  v_season := coalesce(p_season_month, private.zurich_month_start(v_week.ends_at));

  -- Head-to-head: an approved result is compared with the other team's. A team
  -- with no approved result counts as zero, so an explicit zero ties with it.
  select challenge.*
  into v_challenge
  from public.team_week_challenges challenge
  where challenge.team_week_id = p_week_id
    and challenge.kind = 'head_to_head';

  if v_challenge.team_week_id is not null then
    v_birre_result := coalesce((
      select max(submission.result_value)
      from public.team_challenge_submissions submission
      where submission.team_week_id = p_week_id
        and submission.kind = 'head_to_head'
        and submission.team = 'birre'
        and submission.review_status = 'approved'
    ), 0);

    v_salsicce_result := coalesce((
      select max(submission.result_value)
      from public.team_challenge_submissions submission
      where submission.team_week_id = p_week_id
        and submission.kind = 'head_to_head'
        and submission.team = 'salsicce'
        and submission.review_status = 'approved'
    ), 0);

    if v_birre_result > v_salsicce_result then
      insert into public.team_score_transactions (
        team_week_id, team, points, reason, source_id, note
      )
      values (
        p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id,
        'Testa a testa vinto'
      )
      on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
    elsif v_salsicce_result > v_birre_result then
      insert into public.team_score_transactions (
        team_week_id, team, points, reason, source_id, note
      )
      values (
        p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id,
        'Testa a testa vinto'
      )
      on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
    else
      insert into public.team_score_transactions (
        team_week_id, team, points, reason, source_id, note
      )
      values
        (p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id, 'Pareggio'),
        (p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id, 'Pareggio')
      on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
    end if;
  end if;

  select
    coalesce(sum(t.points) filter (where t.team = 'birre'), 0)::integer,
    coalesce(sum(t.points) filter (where t.team = 'salsicce'), 0)::integer
  into v_birre, v_salsicce
  from public.team_score_transactions t
  where t.team_week_id = p_week_id;

  perform private.ensure_season(v_season);

  for v_assignment in
    select a.user_id, a.team
    from public.team_assignments a
    where a.team_week_id = p_week_id
  loop
    perform private.record_point(
      v_assignment.user_id,
      case v_assignment.team when 'birre' then v_birre else v_salsicce end,
      'team_week_reward',
      p_week_id,
      null,
      null,
      v_season
    );
  end loop;

  update public.team_weeks
  set status = 'finalized',
      finalized_at = p_now
  where id = p_week_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Proof retention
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
end;
$$;

revoke all on function public.mark_team_proof_deleted(text[]) from public;
grant execute on function public.mark_team_proof_deleted(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.team_challenge_entries enable row level security;
alter table public.team_challenge_state enable row level security;
alter table public.team_week_challenges enable row level security;
alter table public.team_challenge_submissions enable row level security;

revoke all on table public.team_challenge_entries from anon, authenticated;
revoke all on table public.team_challenge_state from anon, authenticated;
revoke all on table public.team_week_challenges from anon, authenticated;
revoke all on table public.team_challenge_submissions from anon, authenticated;

grant select on table public.team_challenge_entries to authenticated;
grant select on table public.team_week_challenges to authenticated;
grant select on table public.team_challenge_submissions to authenticated;

create policy team_challenge_entries_select_own on public.team_challenge_entries
  for select to authenticated
  using (
    created_by = (select auth.uid())
    and (select private.is_active_member())
  );

create policy team_week_challenges_select_member on public.team_week_challenges
  for select to authenticated
  using ((select private.is_active_member()));

create policy team_challenge_submissions_select_own on public.team_challenge_submissions
  for select to authenticated
  using (
    submitted_by = (select auth.uid())
    and (select private.is_active_member())
  );
