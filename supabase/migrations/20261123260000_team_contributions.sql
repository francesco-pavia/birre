-- Birre Calde — cumulative head-to-head team progress
--
-- A head-to-head challenge runs all week. Any assigned member can log repeated
-- contributions (for example each batch of steps); an Administrator reviews
-- them, and the approved contributions are summed per team at week end. The
-- existing result rule still applies: a team with no approved contribution
-- earns no head-to-head points; equal positive totals tie and pay both teams;
-- neither team reporting pays nothing.
--
-- Within-team challenges keep their single team-level completion.
--
-- Security: the contributor's team is derived from the week assignment, and
-- only an Administrator can approve a contribution. All awarded Birre still go
-- through the existing append-only team ledger at week end.

create table public.team_challenge_contributions (
  id uuid primary key default gen_random_uuid(),
  team_week_id uuid not null references public.team_weeks (id) on delete cascade,
  team public.team_name not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  value numeric not null,
  note text,
  review_status public.challenge_review_status not null default 'pending',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_challenge_contributions_value check (value > 0),
  constraint team_challenge_contributions_text check (
    (note is null or char_length(note) <= 500)
    and (review_note is null or char_length(review_note) <= 500)
  ),
  constraint team_challenge_contributions_review check (
    (review_status = 'pending' and reviewed_at is null)
    or (review_status in ('approved', 'rejected') and reviewed_at is not null)
  )
);

create index team_challenge_contributions_team_idx
  on public.team_challenge_contributions (team_week_id, team, review_status);

create trigger team_challenge_contributions_set_updated_at
  before update on public.team_challenge_contributions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Contributions
-- ---------------------------------------------------------------------------

create or replace function public.submit_team_contribution(
  p_team_week_id uuid,
  p_value numeric,
  p_note text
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

  insert into public.team_challenge_contributions (
    team_week_id, team, user_id, value, note
  )
  values (p_team_week_id, v_team, v_user, p_value, v_note);
end;
$$;

revoke all on function public.submit_team_contribution(uuid, numeric, text) from public;
grant execute on function public.submit_team_contribution(uuid, numeric, text) to authenticated;

create or replace function public.list_team_contribution_reviews()
returns table(
  contribution_id uuid,
  team_week_id uuid,
  team public.team_name,
  display_name text,
  value numeric,
  note text,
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

create or replace function public.review_team_contribution(
  p_contribution_id uuid,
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
  v_contribution public.team_challenge_contributions%rowtype;
  v_week public.team_weeks%rowtype;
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

  select contribution.*
  into v_contribution
  from public.team_challenge_contributions contribution
  where contribution.id = p_contribution_id
  for update;

  if v_contribution.id is null then
    raise exception 'Contribution not found' using errcode = '22023';
  end if;

  if v_contribution.review_status <> 'pending' then
    raise exception 'Contribution already reviewed' using errcode = '22023';
  end if;

  select week.*
  into v_week
  from public.team_weeks week
  where week.id = v_contribution.team_week_id;

  -- Once the week closes the team ledger is about to be finalized, so a late
  -- decision could not change the result.
  if v_week.status <> 'open' or now() >= v_week.ends_at then
    raise exception 'Team week is closed' using errcode = '55000';
  end if;

  update public.team_challenge_contributions
  set review_status = case
        when p_approved then 'approved'::public.challenge_review_status
        else 'rejected'::public.challenge_review_status
      end,
      reviewed_by = v_reviewer,
      reviewed_at = now(),
      review_note = v_note
  where id = p_contribution_id;
end;
$$;

revoke all on function public.review_team_contribution(uuid, boolean, text) from public;
grant execute on function public.review_team_contribution(uuid, boolean, text) to authenticated;

-- Live progress for the week: approved totals per team and the viewer's own
-- contribution history.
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
-- Week finalization: sum approved contributions instead of one final value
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

  v_season := coalesce(p_season_month, private.zurich_month_start(v_week.ends_at));

  -- Head-to-head: the weekly result is the sum of approved contributions. A
  -- team with none forfeits; equal positive totals are a tie; neither side
  -- reporting pays nothing.
  select challenge.*
  into v_challenge
  from public.team_week_challenges challenge
  where challenge.team_week_id = p_week_id
    and challenge.kind = 'head_to_head';

  if v_challenge.team_week_id is not null then
    select sum(contribution.value)
    into v_birre_result
    from public.team_challenge_contributions contribution
    where contribution.team_week_id = p_week_id
      and contribution.team = 'birre'
      and contribution.review_status = 'approved';

    select sum(contribution.value)
    into v_salsicce_result
    from public.team_challenge_contributions contribution
    where contribution.team_week_id = p_week_id
      and contribution.team = 'salsicce'
      and contribution.review_status = 'approved';

    if v_birre_result is not null or v_salsicce_result is not null then
      if v_birre_result is not null and v_salsicce_result is null then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      elsif v_salsicce_result is not null and v_birre_result is null then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      elsif v_birre_result > v_salsicce_result then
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
-- RLS
-- ---------------------------------------------------------------------------

alter table public.team_challenge_contributions enable row level security;
revoke all on table public.team_challenge_contributions from anon, authenticated;
grant select on table public.team_challenge_contributions to authenticated;

create policy team_challenge_contributions_select_own
  on public.team_challenge_contributions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );
