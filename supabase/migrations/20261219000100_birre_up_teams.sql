-- Birre Up! A Squadre — join-code team matches, chain-team results and rewards.
-- Teams come from the current Monday-Sunday assignment; the server owns the
-- clock, winner and rewards through the existing append-only Birre ledger.

create table public.birre_up_matches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references auth.users (id) on delete cascade,
  duration_seconds integer not null,
  status text not null default 'lobby',
  starts_at timestamptz,
  ends_at timestamptz,
  winner_team public.team_name,
  portal_team public.team_name,
  created_at timestamptz not null default now(),
  constraint birre_up_matches_code check (code ~ '^[A-Z0-9]{6}$'),
  constraint birre_up_matches_duration check (duration_seconds in (300, 600, 900, 1200)),
  constraint birre_up_matches_status check (status in ('lobby', 'active', 'finished', 'cancelled')),
  constraint birre_up_matches_times check (
    (status = 'lobby' and starts_at is null and ends_at is null)
    or (status <> 'lobby' and starts_at is not null and ends_at is not null and ends_at > starts_at)
  )
);

create table public.birre_up_match_players (
  match_id uuid not null references public.birre_up_matches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  team public.team_name not null,
  ready boolean not null default false,
  max_altitude integer not null default 0,
  salsicce integer not null default 0,
  portal_reached boolean not null default false,
  last_seen_at timestamptz not null default now(),
  finished_at timestamptz,
  source_id uuid not null unique default gen_random_uuid(),
  primary key (match_id, user_id),
  constraint birre_up_match_players_altitude check (max_altitude between 0 and 365),
  constraint birre_up_match_players_salsicce check (salsicce between 0 and 120)
);

create index birre_up_matches_status_idx on public.birre_up_matches (status, ends_at);
create index birre_up_match_players_match_idx on public.birre_up_match_players (match_id);

create or replace function private.birre_up_team_for_user(p_user uuid)
returns public.team_name
language sql
stable
security definer
set search_path = ''
as $$
  select assignment.team
  from public.team_assignments assignment
  join public.team_weeks week on week.id = assignment.team_week_id
  where assignment.user_id = p_user
    and week.starts_at = private.zurich_day_start(private.zurich_week_start(now()))
  limit 1;
$$;

revoke all on function private.birre_up_team_for_user(uuid) from public;
grant execute on function private.birre_up_team_for_user(uuid) to service_role;

create or replace function public.birre_up_create_match(p_duration_seconds integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_team public.team_name;
  v_code text;
  v_match public.birre_up_matches%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if p_duration_seconds not in (300, 600, 900, 1200) then
    raise exception 'Invalid duration' using errcode = '22023';
  end if;
  v_team := private.birre_up_team_for_user(v_user);
  if v_team is null then
    raise exception 'No team assigned for this week' using errcode = '22023';
  end if;

  loop
    v_code := upper(substring(md5(random()::text || clock_timestamp()::text) from 1 for 6));
    exit when not exists (select 1 from public.birre_up_matches where code = v_code);
  end loop;

  insert into public.birre_up_matches (code, host_id, duration_seconds)
  values (v_code, v_user, p_duration_seconds)
  returning * into v_match;

  insert into public.birre_up_match_players (match_id, user_id, team, ready)
  values (v_match.id, v_user, v_team, true);

  return jsonb_build_object('matchId', v_match.id, 'code', v_code, 'durationSeconds', p_duration_seconds);
end;
$$;

revoke all on function public.birre_up_create_match(integer) from public;
grant execute on function public.birre_up_create_match(integer) to authenticated;

create or replace function public.birre_up_join_match(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_match public.birre_up_matches%rowtype;
  v_team public.team_name;
  v_count integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  select match.* into v_match from public.birre_up_matches match where match.code = upper(btrim(p_code));
  if not found or v_match.status <> 'lobby' then
    raise exception 'Match not available' using errcode = '22023';
  end if;
  v_team := private.birre_up_team_for_user(v_user);
  if v_team is null then
    raise exception 'No team assigned for this week' using errcode = '22023';
  end if;
  select count(*) into v_count from public.birre_up_match_players where match_id = v_match.id;
  if v_count >= 8 then
    raise exception 'Match is full' using errcode = '22023';
  end if;

  insert into public.birre_up_match_players (match_id, user_id, team)
  values (v_match.id, v_user, v_team)
  on conflict (match_id, user_id) do nothing;

  return public.birre_up_match_state(v_match.id);
end;
$$;

revoke all on function public.birre_up_join_match(text) from public;
grant execute on function public.birre_up_join_match(text) to authenticated;

create or replace function public.birre_up_set_ready(p_match_id uuid, p_ready boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_match public.birre_up_matches%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  select match.* into v_match from public.birre_up_matches match where match.id = p_match_id;
  if not found or v_match.status <> 'lobby' then
    raise exception 'Match not available' using errcode = '22023';
  end if;
  update public.birre_up_match_players
  set ready = coalesce(p_ready, false)
  where match_id = p_match_id and user_id = v_user;
  if not found then
    raise exception 'Not in match' using errcode = '42501';
  end if;
  return public.birre_up_match_state(p_match_id);
end;
$$;

revoke all on function public.birre_up_set_ready(uuid, boolean) from public;
grant execute on function public.birre_up_set_ready(uuid, boolean) to authenticated;

create or replace function public.birre_up_start_match(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_match public.birre_up_matches%rowtype;
  v_teams integer;
  v_not_ready integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  select match.* into v_match from public.birre_up_matches match where match.id = p_match_id for update;
  if not found or v_match.status <> 'lobby' or v_match.host_id <> v_user then
    raise exception 'Only the host can start this match' using errcode = '42501';
  end if;
  select count(distinct team), count(*) filter (where not ready)
  into v_teams, v_not_ready
  from public.birre_up_match_players where match_id = p_match_id;
  if v_teams < 2 or v_not_ready > 0 then
    raise exception 'Both teams must be ready' using errcode = '22023';
  end if;

  update public.birre_up_matches
  set status = 'active', starts_at = now(),
      ends_at = now() + (duration_seconds || ' seconds')::interval
  where id = p_match_id;
  return public.birre_up_match_state(p_match_id);
end;
$$;

revoke all on function public.birre_up_start_match(uuid) from public;
grant execute on function public.birre_up_start_match(uuid) to authenticated;

create or replace function public.birre_up_heartbeat(p_match_id uuid)
returns void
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
  update public.birre_up_match_players
  set last_seen_at = now()
  where match_id = p_match_id and user_id = v_user;
end;
$$;

revoke all on function public.birre_up_heartbeat(uuid) from public;
grant execute on function public.birre_up_heartbeat(uuid) to authenticated;

create or replace function public.birre_up_submit_match_result(
  p_match_id uuid,
  p_max_altitude integer,
  p_salsicce integer,
  p_portal boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_match public.birre_up_matches%rowtype;
  v_player public.birre_up_match_players%rowtype;
  v_elapsed integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  select match.* into v_match from public.birre_up_matches match where match.id = p_match_id for update;
  if not found or v_match.status <> 'active' then
    raise exception 'Match not active' using errcode = '22023';
  end if;
  select player.* into v_player from public.birre_up_match_players player
  where player.match_id = p_match_id and player.user_id = v_user;
  if not found then
    raise exception 'Not in match' using errcode = '42501';
  end if;
  if p_max_altitude is null or p_salsicce is null
     or p_max_altitude < 0 or p_max_altitude > 365
     or p_salsicce < 0 or p_salsicce > 120 then
    raise exception 'Invalid result' using errcode = '22023';
  end if;
  v_elapsed := greatest(1, extract(epoch from (now() - v_match.starts_at))::integer);
  if p_max_altitude > v_elapsed * 20 then
    raise exception 'Impossible result' using errcode = '22023';
  end if;
  if coalesce(p_portal, false) and p_max_altitude < 357 then
    raise exception 'Portal not reached' using errcode = '22023';
  end if;

  update public.birre_up_match_players
  set max_altitude = greatest(max_altitude, p_max_altitude),
      salsicce = greatest(salsicce, p_salsicce),
      portal_reached = portal_reached or coalesce(p_portal, false),
      last_seen_at = now()
  where match_id = p_match_id and user_id = v_user;

  if coalesce(p_portal, false) then
    v_match.portal_team := v_player.team;
    update public.birre_up_matches set portal_team = v_player.team where id = p_match_id;
  end if;

  return public.birre_up_match_state(p_match_id);
end;
$$;

revoke all on function public.birre_up_submit_match_result(uuid, integer, integer, boolean) from public;
grant execute on function public.birre_up_submit_match_result(uuid, integer, integer, boolean) to authenticated;

create or replace function private.birre_up_finalize_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.birre_up_matches%rowtype;
  v_player public.birre_up_match_players%rowtype;
  v_birre_score public.team_name;
  v_salsicce_score public.team_name;
  v_birre_max integer;
  v_salsicce_max integer;
  v_winner public.team_name;
  v_today date := private.current_zurich_date();
  v_rewarded_matches integer;
  v_total_today integer;
  v_amount integer;
  v_birre integer;
  v_salsicce_birre integer;
begin
  select match.* into v_match from public.birre_up_matches match where match.id = p_match_id for update;
  if not found or v_match.status <> 'active' then
    return;
  end if;
  if v_match.ends_at > now() and not exists (
    select 1 from public.birre_up_match_players player
    where player.match_id = p_match_id and player.portal_reached
  ) then
    return;
  end if;

  if v_match.portal_team is not null then
    v_winner := v_match.portal_team;
  else
    select team into v_birre_score
    from public.birre_up_match_players
    where match_id = p_match_id
    order by max_altitude desc
    limit 1;
    select max(max_altitude) into v_birre_max
    from public.birre_up_match_players
    where match_id = p_match_id and team = 'birre';
    select max(max_altitude) into v_salsicce_max
    from public.birre_up_match_players
    where match_id = p_match_id and team = 'salsicce';
    if coalesce(v_birre_max, 0) > coalesce(v_salsicce_max, 0) then
      v_winner := 'birre';
    elsif coalesce(v_salsicce_max, 0) > coalesce(v_birre_max, 0) then
      v_winner := 'salsicce';
    else
      v_winner := null;
    end if;
  end if;

  update public.birre_up_matches
  set status = 'finished', winner_team = v_winner
  where id = p_match_id;

  for v_player in
    select player.* from public.birre_up_match_players player where player.match_id = p_match_id
  loop
    select count(distinct transaction.source_id) into v_rewarded_matches
    from public.point_transactions transaction
    where transaction.user_id = v_player.user_id
      and transaction.reason in ('birre_up_team_win', 'birre_up_team_loss')
      and private.zurich_date(transaction.created_at) = v_today;
    select coalesce(sum(transaction.amount), 0) into v_total_today
    from public.point_transactions transaction
    where transaction.user_id = v_player.user_id
      and transaction.reason in ('birre_up_team_win', 'birre_up_team_loss', 'birre_up_team_salsicce')
      and private.zurich_date(transaction.created_at) = v_today;

    v_amount := case
      when v_winner is null then 5
      when v_player.team = v_winner then 15
      else 5
    end;
    v_birre := case when v_rewarded_matches < 2 then least(v_amount, greatest(30 - v_total_today, 0)) else 0 end;
    if v_birre > 0 then
      perform private.record_point(
        v_player.user_id, v_birre,
        (case when v_player.team = v_winner then 'birre_up_team_win' else 'birre_up_team_loss' end)::public.point_reason,
        v_player.source_id,
        format('Birre Up! A Squadre · %s', case when v_winner is null then 'pareggio' else v_player.team::text end),
        null, null
      );
      v_total_today := v_total_today + v_birre;
    end if;

    if v_winner is not null and v_player.team = v_winner and v_rewarded_matches < 2 then
      v_salsicce_birre := least(
        v_player.salsicce / 10,
        greatest(30 - v_total_today, 0)
      );
      if v_salsicce_birre > 0 then
        perform private.record_point(
          v_player.user_id, v_salsicce_birre, 'birre_up_team_salsicce', v_player.source_id,
          format('Birre Up! A Squadre · %s 🌭 convertite', v_player.salsicce),
          null, null
        );
      end if;
    end if;
  end loop;
end;
$$;

revoke all on function private.birre_up_finalize_match(uuid) from public;
grant execute on function private.birre_up_finalize_match(uuid) to service_role;

create or replace function public.birre_up_match_state(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_match public.birre_up_matches%rowtype;
  v_players jsonb;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  select match.* into v_match from public.birre_up_matches match where match.id = p_match_id;
  if not found then
    raise exception 'Match not found' using errcode = '22023';
  end if;
  if v_match.status = 'active' and v_match.ends_at <= now() then
    perform private.birre_up_finalize_match(p_match_id);
    select match.* into v_match from public.birre_up_matches match where match.id = p_match_id;
  end if;

  select jsonb_agg(jsonb_build_object(
    'userId', player.user_id,
    'team', player.team,
    'ready', player.ready,
    'maxAltitude', player.max_altitude,
    'salsicce', player.salsicce,
    'portalReached', player.portal_reached,
    'lastSeenAt', player.last_seen_at
  ) order by player.team, player.user_id)
  into v_players
  from public.birre_up_match_players player
  where player.match_id = p_match_id;

  return jsonb_build_object(
    'matchId', v_match.id,
    'code', v_match.code,
    'hostId', v_match.host_id,
    'durationSeconds', v_match.duration_seconds,
    'status', v_match.status,
    'startsAt', v_match.starts_at,
    'endsAt', v_match.ends_at,
    'winnerTeam', v_match.winner_team,
    'viewerTeam', private.birre_up_team_for_user(v_user),
    'players', coalesce(v_players, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.birre_up_match_state(uuid) from public;
grant execute on function public.birre_up_match_state(uuid) to authenticated;

alter table public.birre_up_matches enable row level security;
alter table public.birre_up_match_players enable row level security;

revoke all on table public.birre_up_matches from anon, authenticated;
revoke all on table public.birre_up_match_players from anon, authenticated;
grant select on table public.birre_up_matches to authenticated;
grant select on table public.birre_up_match_players to authenticated;

create policy birre_up_matches_select_member
  on public.birre_up_matches for select to authenticated
  using (private.is_active_member());

create or replace function private.birre_up_is_match_player(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.birre_up_match_players player
    where player.match_id = p_match_id and player.user_id = (select auth.uid())
  );
$$;

revoke all on function private.birre_up_is_match_player(uuid) from public;
grant execute on function private.birre_up_is_match_player(uuid) to authenticated;

create policy birre_up_match_players_select_member
  on public.birre_up_match_players for select to authenticated
  using (private.is_active_member() and private.birre_up_is_match_player(match_id));

alter publication supabase_realtime add table public.birre_up_matches;
alter publication supabase_realtime add table public.birre_up_match_players;
