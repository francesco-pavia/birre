-- Birre Calde — group timezone is Europe/Zurich
--
-- The group lives in Zurich, so every local-day boundary, season month, and
-- team week is derived from Europe/Zurich. Europe/Zurich and Europe/Rome share
-- the same UTC offset and daylight-saving rules, so no stored instant, activity
-- date, or season month moves.
--
-- The calendar helpers are renamed and every function that calls them is
-- re-created with the new names. CREATE OR REPLACE keeps the existing grants,
-- so the service_role-only boundary on the private helpers is unchanged.

-- ---------------------------------------------------------------------------
-- Group settings
-- ---------------------------------------------------------------------------

alter table public.group_settings
  drop constraint group_settings_timezone;

alter table public.group_settings
  alter column timezone set default 'Europe/Zurich';

update public.group_settings
set timezone = 'Europe/Zurich'
where timezone <> 'Europe/Zurich';

alter table public.group_settings
  add constraint group_settings_timezone check (timezone = 'Europe/Zurich');

-- ---------------------------------------------------------------------------
-- Calendar helpers
-- ---------------------------------------------------------------------------

alter function private.rome_date(timestamptz) rename to zurich_date;
alter function private.current_rome_date() rename to current_zurich_date;
alter function private.rome_day_start(date) rename to zurich_day_start;
alter function private.rome_month_start(timestamptz) rename to zurich_month_start;
alter function private.rome_week_start(timestamptz) rename to zurich_week_start;

create or replace function private.zurich_date(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'Europe/Zurich')::date;
$$;

create or replace function private.current_zurich_date()
returns date
language sql
stable
set search_path = ''
as $$
  select private.zurich_date(now());
$$;

create or replace function private.zurich_day_start(p_date date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select p_date::timestamp at time zone 'Europe/Zurich';
$$;

create or replace function private.zurich_month_start(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', private.zurich_date(p_at))::date;
$$;

create or replace function private.current_season_month()
returns date
language sql
stable
set search_path = ''
as $$
  select private.zurich_month_start(now());
$$;

create or replace function private.zurich_week_start(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', private.zurich_date(p_at))::date;
$$;

create or replace function private.ensure_team_week(p_at timestamptz)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_week_start date := private.zurich_week_start(p_at);
  v_starts_at timestamptz := private.zurich_day_start(v_week_start);
  v_ends_at timestamptz := private.zurich_day_start(v_week_start + 7);
  v_week_id uuid;
  v_has_assignments boolean;
  v_swap boolean;
begin
  insert into public.team_weeks (starts_at, ends_at)
  values (v_starts_at, v_ends_at)
  on conflict (starts_at) do nothing;

  select id
  into v_week_id
  from public.team_weeks
  where starts_at = v_starts_at
  for update;

  if v_week_id is null then
    raise exception 'Team week could not be created' using errcode = 'P0001';
  end if;

  select exists (
    select 1 from public.team_assignments a where a.team_week_id = v_week_id
  )
  into v_has_assignments;

  if not v_has_assignments then
    v_swap := random() < 0.5;

    insert into public.team_assignments (team_week_id, user_id, team)
    select
      v_week_id,
      ranked.user_id,
      case
        when ((ranked.rn % 2 = 1) = v_swap) then 'birre'::public.team_name
        else 'salsicce'::public.team_name
      end
    from (
      select
        m.user_id,
        row_number() over (order by random()) as rn
      from public.memberships m
      where m.status = 'active'
    ) ranked;
  end if;

  return v_week_id;
end;
$$;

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
  v_birre integer;
  v_salsicce integer;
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

create or replace function private.close_season(
  p_month date,
  p_now timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season public.seasons%rowtype;
begin
  select *
  into v_season
  from public.seasons
  where month_start = p_month
  for update;

  if not found then
    raise exception 'Season not found' using errcode = 'P0002';
  end if;

  if v_season.status = 'closed' then
    return;
  end if;

  if v_season.month_end >= private.zurich_date(p_now) then
    raise exception 'Season has not ended' using errcode = '22023';
  end if;

  with scored as (
    select
      m.user_id,
      coalesce(sum(pt.amount), 0)::bigint as score
    from public.memberships m
    left join public.point_transactions pt
      on pt.user_id = m.user_id
      and pt.season_month = p_month
    where m.status = 'active'
      or exists (
        select 1
        from public.point_transactions earned
        where earned.user_id = m.user_id
          and earned.season_month = p_month
      )
    group by m.user_id
  ),
  ranked as (
    select
      user_id,
      score,
      dense_rank() over (order by score desc) as rank_position
    from scored
  )
  insert into public.season_badges (season_month, user_id, "position", score)
  select p_month, user_id, rank_position::integer, score
  from ranked
  on conflict (season_month, user_id) do nothing;

  update public.seasons
  set status = 'closed',
      closed_at = p_now
  where month_start = p_month;
end;
$$;

create or replace function public.close_due_seasons()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  for v_month in
    select month_start
    from public.seasons
    where status = 'active'
      and month_end < private.current_zurich_date()
    order by month_start
  loop
    perform private.close_season(v_month, now());
  end loop;
end;
$$;

create or replace function private.close_daily_activity(
  p_activity_id uuid,
  p_closed_at timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity public.daily_activities;
  v_max integer;
  v_leaders integer;
  v_winner integer;
  v_user uuid;
  v_closed_at timestamptz := coalesce(p_closed_at, now());
begin
  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null or v_activity.status = 'closed' then
    return;
  end if;

  if v_activity.kind = 'poll' then
    select max(counted.votes)
    into v_max
    from (
      select participation.option_index, count(*)::integer as votes
      from public.daily_participations participation
      where participation.activity_id = p_activity_id
        and participation.option_index is not null
      group by participation.option_index
    ) counted;

    if coalesce(v_max, 0) > 0 then
      select count(*)
      into v_leaders
      from (
        select participation.option_index, count(*)::integer as votes
        from public.daily_participations participation
        where participation.activity_id = p_activity_id
          and participation.option_index is not null
        group by participation.option_index
      ) counted
      where counted.votes = v_max;

      if v_leaders = 1 then
        select counted.option_index
        into v_winner
        from (
          select participation.option_index, count(*)::integer as votes
          from public.daily_participations participation
          where participation.activity_id = p_activity_id
            and participation.option_index is not null
          group by participation.option_index
        ) counted
        where counted.votes = v_max;

        for v_user in
          select participation.user_id
          from public.daily_participations participation
          where participation.activity_id = p_activity_id
            and participation.option_index = v_winner
        loop
          perform private.record_point(
            v_user,
            25,
            'daily_poll_bonus',
            p_activity_id,
            'Bonus sondaggio',
            null,
            private.zurich_month_start(v_activity.opens_at)
          );
        end loop;
      end if;
    end if;
  end if;

  update public.daily_activities
  set status = 'closed', closed_at = v_closed_at
  where id = p_activity_id;
end;
$$;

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
    private.zurich_day_start(v_date),
    private.zurich_day_start(v_date + 1),
    v_eligible
  )
  returning id into v_activity_id;

  return v_activity_id;
end;
$$;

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
    'myOption', (
      select participation.option_index
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.user_id = v_viewer
    ),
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
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.vote_daily_poll(
  p_activity_id uuid,
  p_option_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_option_count integer;
  v_total integer;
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

  if v_activity.kind <> 'poll' then
    raise exception 'Activity is not a poll' using errcode = '22023';
  end if;

  if v_activity.status <> 'open'
    or now() < v_activity.opens_at
    or now() >= v_activity.closes_at
  then
    raise exception 'Poll is closed' using errcode = '55000';
  end if;

  v_option_count := coalesce(array_length(v_activity.options, 1), 0);

  if p_option_index is null
    or p_option_index < 0
    or p_option_index >= v_option_count
  then
    raise exception 'Invalid poll option' using errcode = '22023';
  end if;

  insert into public.daily_participations (activity_id, user_id, option_index)
  values (p_activity_id, v_user, p_option_index)
  on conflict (activity_id, user_id) do update
  set option_index = excluded.option_index, updated_at = now();

  perform private.record_point(
    v_user,
    25,
    'daily_poll_vote',
    p_activity_id,
    'Voto sondaggio',
    null,
    private.zurich_month_start(v_activity.opens_at)
  );

  select count(*)
  into v_total
  from public.daily_participations participation
  where participation.activity_id = p_activity_id;

  if v_activity.eligible_member_count > 0
    and v_total >= v_activity.eligible_member_count
  then
    perform private.close_daily_activity(p_activity_id, now());
  end if;

  return public.get_daily_activity(v_activity.activity_date);
end;
$$;
