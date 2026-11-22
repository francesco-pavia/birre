-- Birre Calde — scoring foundation
--
-- Individual Birre live in an append-only ledger. Monthly seasons and weekly
-- team results are derived from that ledger and from immutable team
-- assignments, so a retry cannot pay the same award twice.
--
-- Security model:
--   * Clients can only read. Ledger rows are visible to their owner alone.
--   * Awards are inserted by SECURITY DEFINER functions, never by the client.
--   * Weekly rewards are keyed by (member, reason, team week), so finalizing
--     the same week again inserts nothing.
--   * Team assignments are fixed for the week and are not rebuilt on retry.

create type public.season_status as enum ('active', 'closed');
create type public.team_name as enum ('birre', 'salsicce');
create type public.team_week_status as enum ('open', 'finalized');
create type public.team_point_reason as enum ('head_to_head', 'within_team', 'correction');
create type public.point_reason as enum (
  'daily_photo_correct',
  'daily_poll_vote',
  'daily_poll_bonus',
  'daily_custom_reward',
  'team_week_reward',
  'bet_stake',
  'bet_refund',
  'bet_payout',
  'wheel_prize',
  'impostor_prize',
  'correction'
);

-- ---------------------------------------------------------------------------
-- Calendar helpers (group timezone)
-- ---------------------------------------------------------------------------

create or replace function private.rome_date(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'Europe/Rome')::date;
$$;

revoke all on function private.rome_date(timestamptz) from public;
grant execute on function private.rome_date(timestamptz) to service_role;

create or replace function private.current_rome_date()
returns date
language sql
stable
set search_path = ''
as $$
  select private.rome_date(now());
$$;

revoke all on function private.current_rome_date() from public;
grant execute on function private.current_rome_date() to service_role;

create or replace function private.rome_day_start(p_date date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select p_date::timestamp at time zone 'Europe/Rome';
$$;

revoke all on function private.rome_day_start(date) from public;
grant execute on function private.rome_day_start(date) to service_role;

create or replace function private.rome_month_start(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', private.rome_date(p_at))::date;
$$;

revoke all on function private.rome_month_start(timestamptz) from public;
grant execute on function private.rome_month_start(timestamptz) to service_role;

create or replace function private.current_season_month()
returns date
language sql
stable
set search_path = ''
as $$
  select private.rome_month_start(now());
$$;

revoke all on function private.current_season_month() from public;
grant execute on function private.current_season_month() to service_role;

create or replace function private.rome_week_start(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', private.rome_date(p_at))::date;
$$;

revoke all on function private.rome_week_start(timestamptz) from public;
grant execute on function private.rome_week_start(timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.seasons (
  month_start date primary key,
  month_end date not null,
  status public.season_status not null default 'active',
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint seasons_month_start_first_day check (
    month_start = date_trunc('month', month_start)::date
  ),
  constraint seasons_month_end_last_day check (
    month_end = (month_start + interval '1 month - 1 day')::date
  ),
  constraint seasons_closed_state check (
    (status = 'active' and closed_at is null)
    or (status = 'closed' and closed_at is not null)
  )
);

create index seasons_status_idx on public.seasons (status);

create table public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null,
  reason public.point_reason not null,
  source_id uuid,
  season_month date not null default private.current_season_month()
    references public.seasons (month_start) on delete restrict,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint point_transactions_amount check (
    amount <> 0 and amount between -1000000 and 1000000
  ),
  constraint point_transactions_season_month check (
    season_month = date_trunc('month', season_month)::date
  ),
  constraint point_transactions_note_length check (
    note is null or char_length(note) <= 500
  )
);

create index point_transactions_user_created_idx
  on public.point_transactions (user_id, created_at desc);
create index point_transactions_season_idx
  on public.point_transactions (season_month, user_id);
-- One award per member, reason, and source. Null sources allow corrections and
-- other one-off rows to repeat.
create unique index point_transactions_source_idx
  on public.point_transactions (user_id, reason, source_id)
  where source_id is not null;

create table public.season_badges (
  season_month date not null references public.seasons (month_start) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  position integer not null,
  score bigint not null,
  created_at timestamptz not null default now(),
  primary key (season_month, user_id),
  constraint season_badges_position check (position >= 1),
  constraint season_badges_month check (
    season_month = date_trunc('month', season_month)::date
  )
);

create index season_badges_user_idx on public.season_badges (user_id);

create table public.team_weeks (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null unique,
  ends_at timestamptz not null,
  status public.team_week_status not null default 'open',
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  constraint team_weeks_order check (ends_at > starts_at),
  constraint team_weeks_finalized_state check (
    (status = 'open' and finalized_at is null)
    or (status = 'finalized' and finalized_at is not null)
  )
);

create index team_weeks_status_idx on public.team_weeks (status, ends_at);

create table public.team_assignments (
  team_week_id uuid not null references public.team_weeks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  team public.team_name not null,
  assigned_at timestamptz not null default now(),
  primary key (team_week_id, user_id)
);

create index team_assignments_user_idx on public.team_assignments (user_id);

create table public.team_score_transactions (
  id uuid primary key default gen_random_uuid(),
  team_week_id uuid not null references public.team_weeks (id) on delete cascade,
  team public.team_name not null,
  points integer not null,
  reason public.team_point_reason not null,
  source_id uuid,
  note text,
  created_at timestamptz not null default now(),
  constraint team_score_transactions_points check (points > 0 and points <= 1000),
  constraint team_score_transactions_note_length check (
    note is null or char_length(note) <= 500
  ),
  constraint team_score_transactions_source check (
    reason = 'correction' or source_id is not null
  )
);

-- A week has at most one head-to-head and one within-team award per team.
create unique index team_score_transactions_challenge_idx
  on public.team_score_transactions (team_week_id, team, reason)
  where reason <> 'correction';

-- ---------------------------------------------------------------------------
-- Append-only guards
-- ---------------------------------------------------------------------------

create or replace function private.reject_append_only_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Scoring records are append-only' using errcode = '42501';
end;
$$;

revoke all on function private.reject_append_only_change() from public;
grant execute on function private.reject_append_only_change() to service_role;

create trigger point_transactions_append_only
  before update or delete on public.point_transactions
  for each row execute function private.reject_append_only_change();

create trigger season_badges_append_only
  before update or delete on public.season_badges
  for each row execute function private.reject_append_only_change();

create trigger team_score_transactions_append_only
  before update or delete on public.team_score_transactions
  for each row execute function private.reject_append_only_change();

-- ---------------------------------------------------------------------------
-- Internal award and period helpers
-- ---------------------------------------------------------------------------

create or replace function private.ensure_season(p_month date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_month is null or p_month <> date_trunc('month', p_month)::date then
    raise exception 'Season month must be the first day of a month'
      using errcode = '22023';
  end if;

  insert into public.seasons (month_start, month_end)
  values (p_month, (p_month + interval '1 month - 1 day')::date)
  on conflict (month_start) do nothing;
end;
$$;

revoke all on function private.ensure_season(date) from public;
grant execute on function private.ensure_season(date) to service_role;

create or replace function private.record_point(
  p_user_id uuid,
  p_amount integer,
  p_reason public.point_reason,
  p_source_id uuid default null,
  p_note text default null,
  p_created_by uuid default null,
  p_season_month date default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := coalesce(p_season_month, private.current_season_month());
  v_inserted boolean := false;
begin
  if p_user_id is null then
    raise exception 'Member required' using errcode = '22023';
  end if;

  if p_amount = 0 then
    return false;
  end if;

  perform private.ensure_season(v_month);

  insert into public.point_transactions (
    user_id,
    amount,
    reason,
    source_id,
    season_month,
    note,
    created_by
  )
  values (
    p_user_id,
    p_amount,
    p_reason,
    p_source_id,
    v_month,
    p_note,
    p_created_by
  )
  on conflict (user_id, reason, source_id) where source_id is not null do nothing;

  v_inserted := found;
  return v_inserted;
end;
$$;

revoke all on function private.record_point(uuid, integer, public.point_reason, uuid, text, uuid, date) from public;
grant execute on function private.record_point(uuid, integer, public.point_reason, uuid, text, uuid, date) to service_role;

create or replace function private.ensure_team_week(p_at timestamptz)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_week_start date := private.rome_week_start(p_at);
  v_starts_at timestamptz := private.rome_day_start(v_week_start);
  v_ends_at timestamptz := private.rome_day_start(v_week_start + 7);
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

revoke all on function private.ensure_team_week(timestamptz) from public;
grant execute on function private.ensure_team_week(timestamptz) to service_role;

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
  v_season := coalesce(p_season_month, private.rome_month_start(v_week.ends_at));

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

revoke all on function private.finalize_team_week(uuid, timestamptz, date) from public;
grant execute on function private.finalize_team_week(uuid, timestamptz, date) to service_role;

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

  if v_season.month_end >= private.rome_date(p_now) then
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

revoke all on function private.close_season(date, timestamptz) from public;
grant execute on function private.close_season(date, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Public operations
-- ---------------------------------------------------------------------------

create or replace function public.ensure_current_team_week()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return private.ensure_team_week(now());
end;
$$;

revoke all on function public.ensure_current_team_week() from public;
grant execute on function public.ensure_current_team_week() to authenticated;

create or replace function public.process_due_team_weeks()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  for v_week_id in
    select id
    from public.team_weeks
    where status = 'open'
      and ends_at <= now()
    order by starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;
end;
$$;

revoke all on function public.process_due_team_weeks() from public;
grant execute on function public.process_due_team_weeks() to authenticated;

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
      and month_end < private.current_rome_date()
    order by month_start
  loop
    perform private.close_season(v_month, now());
  end loop;
end;
$$;

revoke all on function public.close_due_seasons() from public;
grant execute on function public.close_due_seasons() to authenticated;

create or replace function public.get_monthly_leaderboard(p_month date default null)
returns table (
  user_id uuid,
  display_name text,
  score bigint,
  "position" bigint,
  is_viewer boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := coalesce(p_month, private.current_season_month());
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if v_month <> date_trunc('month', v_month)::date then
    raise exception 'Season month must be the first day of a month'
      using errcode = '22023';
  end if;

  return query
  with scored as (
    select
      m.user_id,
      p.display_name,
      coalesce(sum(pt.amount), 0)::bigint as score
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    left join public.point_transactions pt
      on pt.user_id = m.user_id
      and pt.season_month = v_month
    where m.status = 'active'
    group by m.user_id, p.display_name
  ),
  ranked as (
    select
      scored.user_id,
      scored.display_name,
      scored.score,
      dense_rank() over (order by scored.score desc) as rank_position
    from scored
  )
  select
    ranked.user_id,
    ranked.display_name,
    ranked.score,
    ranked.rank_position as "position",
    ranked.user_id = (select auth.uid())
  from ranked
  order by ranked.rank_position, ranked.display_name;
end;
$$;

revoke all on function public.get_monthly_leaderboard(date) from public;
grant execute on function public.get_monthly_leaderboard(date) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.seasons enable row level security;
alter table public.point_transactions enable row level security;
alter table public.season_badges enable row level security;
alter table public.team_weeks enable row level security;
alter table public.team_assignments enable row level security;
alter table public.team_score_transactions enable row level security;

revoke all on table public.seasons from anon, authenticated;
revoke all on table public.point_transactions from anon, authenticated;
revoke all on table public.season_badges from anon, authenticated;
revoke all on table public.team_weeks from anon, authenticated;
revoke all on table public.team_assignments from anon, authenticated;
revoke all on table public.team_score_transactions from anon, authenticated;

grant select on table public.seasons to authenticated;
grant select on table public.point_transactions to authenticated;
grant select on table public.season_badges to authenticated;
grant select on table public.team_weeks to authenticated;
grant select on table public.team_assignments to authenticated;
grant select on table public.team_score_transactions to authenticated;

create policy point_transactions_select_own on public.point_transactions
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );

create policy seasons_select_member on public.seasons
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy season_badges_select_member on public.season_badges
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy team_weeks_select_member on public.team_weeks
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy team_assignments_select_member on public.team_assignments
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy team_score_transactions_select_member on public.team_score_transactions
  for select
  to authenticated
  using ((select private.is_active_member()));
