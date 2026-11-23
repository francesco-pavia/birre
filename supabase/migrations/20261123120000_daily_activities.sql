-- Birre Calde — daily activities (poll slice)
--
-- One shared activity per Europe/Rome calendar day, drawn from member-submitted
-- pools. A poll awards 25 Birre for voting (idempotent per member and activity)
-- and 25 more to the plurality option when it closes.
--
-- Security model:
--   * Clients can only read activities, their own participation, and their own
--     pool submissions. Every write goes through a SECURITY DEFINER function.
--   * Pool entries never repeat until every active entry of that type has been
--     drawn at least once.
--   * Birre awards reuse the append-only ledger, so retries cannot pay twice.

create type public.daily_activity_kind as enum ('photo', 'poll', 'custom');
create type public.daily_activity_status as enum ('open', 'closed');
create type public.pool_entry_status as enum ('active', 'withdrawn');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.daily_pool_entries (
  id uuid primary key default gen_random_uuid(),
  kind public.daily_activity_kind not null,
  created_by uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null,
  options text[],
  status public.pool_entry_status not null default 'active',
  drawn_cycle integer,
  created_at timestamptz not null default now(),
  constraint daily_pool_entries_title_length check (
    char_length(btrim(title)) between 5 and 140
  ),
  constraint daily_pool_entries_options check (
    case
      when kind = 'poll' then
        options is not null
        and coalesce(array_length(options, 1), 0) between 2 and 6
      else options is null
    end
  )
);

create index daily_pool_entries_draw_idx
  on public.daily_pool_entries (kind, status, drawn_cycle);

create table public.daily_pool_state (
  kind public.daily_activity_kind primary key,
  cycle integer not null default 1,
  constraint daily_pool_state_cycle check (cycle >= 1)
);

insert into public.daily_pool_state (kind)
values ('photo'), ('poll'), ('custom');

create table public.daily_activities (
  id uuid primary key default gen_random_uuid(),
  activity_date date not null unique,
  kind public.daily_activity_kind not null,
  pool_entry_id uuid not null references public.daily_pool_entries (id),
  title text not null,
  options text[],
  status public.daily_activity_status not null default 'open',
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  eligible_member_count integer not null default 0,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint daily_activities_window check (closes_at > opens_at),
  constraint daily_activities_options check (
    case
      when kind = 'poll' then
        options is not null
        and coalesce(array_length(options, 1), 0) between 2 and 6
      else options is null
    end
  ),
  constraint daily_activities_closed_at check (
    (status = 'open' and closed_at is null)
    or (status = 'closed' and closed_at is not null)
  )
);

create index daily_activities_status_idx
  on public.daily_activities (status, closes_at);

create table public.daily_participations (
  activity_id uuid not null references public.daily_activities (id) on delete cascade,
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  option_index integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (activity_id, user_id),
  constraint daily_participations_option check (
    option_index is null or option_index between 0 and 5
  )
);

create index daily_participations_option_idx
  on public.daily_participations (activity_id, option_index);

create trigger daily_participations_set_updated_at
  before update on public.daily_participations
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Marks one eligible entry of a kind as drawn in the current cycle, reshuffling
-- the pool once every active entry has been used.
create or replace function private.draw_pool_entry(p_kind public.daily_activity_kind)
returns public.daily_pool_entries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle integer;
  v_entry public.daily_pool_entries;
begin
  select state.cycle
  into v_cycle
  from public.daily_pool_state state
  where state.kind = p_kind
  for update;

  if v_cycle is null then
    raise exception 'Unknown activity kind' using errcode = '22023';
  end if;

  select entry.*
  into v_entry
  from public.daily_pool_entries entry
  where entry.kind = p_kind
    and entry.status = 'active'
    and coalesce(entry.drawn_cycle, 0) < v_cycle
  order by random()
  limit 1;

  if v_entry.id is null then
    update public.daily_pool_state
    set cycle = cycle + 1
    where kind = p_kind
    returning cycle into v_cycle;

    select entry.*
    into v_entry
    from public.daily_pool_entries entry
    where entry.kind = p_kind
      and entry.status = 'active'
    order by random()
    limit 1;
  end if;

  if v_entry.id is not null then
    update public.daily_pool_entries
    set drawn_cycle = v_cycle
    where id = v_entry.id;

    v_entry.drawn_cycle := v_cycle;
  end if;

  return v_entry;
end;
$$;

revoke all on function private.draw_pool_entry(public.daily_activity_kind) from public;
grant execute on function private.draw_pool_entry(public.daily_activity_kind) to service_role;

-- Closes a poll and awards the plurality bonus. Re-running it is harmless: the
-- status check stops a second pass and the ledger key stops duplicate awards.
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
            private.rome_month_start(v_activity.opens_at)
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

revoke all on function private.close_daily_activity(uuid, timestamptz) from public;
grant execute on function private.close_daily_activity(uuid, timestamptz) to service_role;

create or replace function private.close_due_daily_activities()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_id uuid;
begin
  for v_activity_id in
    select activity.id
    from public.daily_activities activity
    where activity.status = 'open'
      and activity.closes_at <= now()
    order by activity.activity_date
  loop
    perform private.close_daily_activity(v_activity_id, now());
  end loop;
end;
$$;

revoke all on function private.close_due_daily_activities() from public;
grant execute on function private.close_due_daily_activities() to service_role;

-- ---------------------------------------------------------------------------
-- Public API
-- ---------------------------------------------------------------------------

-- Closes expired activities and returns today's activity id, drawing one when
-- the day has none yet. Returns null while every pool is empty.
create or replace function public.ensure_daily_activity()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := private.current_rome_date();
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
    private.rome_day_start(v_date),
    private.rome_day_start(v_date + 1),
    v_eligible
  )
  returning id into v_activity_id;

  return v_activity_id;
end;
$$;

revoke all on function public.ensure_daily_activity() from public;
grant execute on function public.ensure_daily_activity() to authenticated;

-- Activity payload for the Play and Home screens. Creates today's activity when
-- p_date is null; past dates are read-only.
create or replace function public.get_daily_activity(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_date date := coalesce(p_date, private.current_rome_date());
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

revoke all on function public.get_daily_activity(date) from public;
grant execute on function public.get_daily_activity(date) to authenticated;

-- Records or changes a member's vote. The 25 Birre vote award is keyed by
-- activity, so changing the answer pays nothing extra. Voting last can close the
-- poll early once every member counted at opening has voted.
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
    private.rome_month_start(v_activity.opens_at)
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

revoke all on function public.vote_daily_poll(uuid, integer) from public;
grant execute on function public.vote_daily_poll(uuid, integer) to authenticated;

-- Adds a poll to the daily pool. Every active member may submit; no prior
-- approval is needed, matching the agreed pool rules.
create or replace function public.submit_poll(
  p_question text,
  p_options text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_question text := btrim(coalesce(p_question, ''));
  v_options text[];
  v_entry_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_question) < 5 or char_length(v_question) > 140 then
    raise exception 'Question must be between 5 and 140 characters'
      using errcode = '22023';
  end if;

  v_options := array(
    select btrim(option)
    from unnest(coalesce(p_options, '{}'::text[])) as option
    where btrim(option) <> ''
  );

  if coalesce(array_length(v_options, 1), 0) < 2
    or array_length(v_options, 1) > 6
  then
    raise exception 'A poll needs between 2 and 6 options'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(v_options) as option where char_length(option) > 80
  ) then
    raise exception 'Options must be at most 80 characters'
      using errcode = '22023';
  end if;

  if (
    select count(distinct lower(option)) from unnest(v_options) as option
  ) <> array_length(v_options, 1) then
    raise exception 'Poll options must be distinct' using errcode = '22023';
  end if;

  insert into public.daily_pool_entries (kind, created_by, title, options)
  values ('poll', v_user, v_question, v_options)
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_poll(text, text[]) from public;
grant execute on function public.submit_poll(text, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.daily_pool_entries enable row level security;
alter table public.daily_pool_state enable row level security;
alter table public.daily_activities enable row level security;
alter table public.daily_participations enable row level security;

revoke all on table public.daily_pool_entries from anon, authenticated;
revoke all on table public.daily_pool_state from anon, authenticated;
revoke all on table public.daily_activities from anon, authenticated;
revoke all on table public.daily_participations from anon, authenticated;

grant select on table public.daily_pool_entries to authenticated;
grant select on table public.daily_activities to authenticated;
grant select on table public.daily_participations to authenticated;

create policy daily_pool_entries_select_own on public.daily_pool_entries
  for select
  to authenticated
  using (
    created_by = (select auth.uid())
    and (select private.is_active_member())
  );

create policy daily_activities_select_member on public.daily_activities
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy daily_participations_select_own on public.daily_participations
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );
