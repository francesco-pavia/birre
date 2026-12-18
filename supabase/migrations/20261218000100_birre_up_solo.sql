-- Birre Up! — server-authoritative Solo results, capped rewards and records.
-- The client sends a run result; the database validates bounds, derives zones
-- and personal records, and writes Birre through the existing ledger. Awards
-- are idempotent per run and capped per Zurich day.

create table public.birre_up_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_run_id uuid not null,
  max_altitude integer not null,
  duration_ms integer not null,
  salsicce integer not null,
  falls integer not null,
  zones_completed integer not null,
  personal_record boolean not null default false,
  birre_awarded integer not null default 0,
  source_id uuid not null unique default gen_random_uuid(),
  finished_at timestamptz not null default now(),
  constraint birre_up_runs_client_run_unique unique (user_id, client_run_id),
  constraint birre_up_runs_altitude check (max_altitude between 0 and 365),
  constraint birre_up_runs_duration check (duration_ms between 1000 and 86400000),
  constraint birre_up_runs_salsicce check (salsicce between 0 and 120),
  constraint birre_up_runs_falls check (falls between 0 and 10000),
  constraint birre_up_runs_zones check (zones_completed between 0 and 5),
  constraint birre_up_runs_reward check (birre_awarded between 0 and 35)
);

create index birre_up_runs_user_finished_idx
  on public.birre_up_runs (user_id, finished_at desc);
create index birre_up_runs_altitude_idx
  on public.birre_up_runs (max_altitude desc, duration_ms);

create or replace function public.submit_birre_up_run(
  p_client_run_id uuid,
  p_max_altitude integer,
  p_duration_ms integer,
  p_salsicce integer,
  p_falls integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := private.current_zurich_date();
  v_existing public.birre_up_runs%rowtype;
  v_run public.birre_up_runs%rowtype;
  v_previous_best integer;
  v_previous_zones_today integer;
  v_new_zones integer;
  v_zone_today integer;
  v_zones_completed integer;
  v_personal_record boolean;
  v_record_eligible boolean;
  v_zone_birre integer := 0;
  v_record_birre integer := 0;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if p_client_run_id is null then
    raise exception 'Run id required' using errcode = '22023';
  end if;

  -- Serialise submissions per member so two tabs cannot both earn a daily cap.
  perform pg_advisory_xact_lock(hashtext(v_user::text || ':birre-up-solo'));

  select run.* into v_existing
  from public.birre_up_runs run
  where run.user_id = v_user and run.client_run_id = p_client_run_id;

  if found then
    return jsonb_build_object(
      'runId', v_existing.id,
      'maxAltitude', v_existing.max_altitude,
      'durationMs', v_existing.duration_ms,
      'salsicce', v_existing.salsicce,
      'falls', v_existing.falls,
      'zonesCompleted', v_existing.zones_completed,
      'personalRecord', v_existing.personal_record,
      'birreAwarded', v_existing.birre_awarded,
      'duplicate', true
    );
  end if;

  if p_max_altitude is null or p_duration_ms is null or p_salsicce is null or p_falls is null then
    raise exception 'Invalid run result' using errcode = '22023';
  end if;
  if p_max_altitude < 0 or p_max_altitude > 365
     or p_duration_ms < 1000 or p_duration_ms > 86400000
     or p_salsicce < 0 or p_salsicce > 120
     or p_falls < 0 or p_falls > 10000 then
    raise exception 'Run result out of range' using errcode = '22023';
  end if;
  -- No climb can average more than 20 m/s; rejects instant max-altitude runs.
  if p_max_altitude > ((p_duration_ms / 1000) * 20)::integer then
    raise exception 'Impossible run result' using errcode = '22023';
  end if;

  v_zones_completed := least(5, p_max_altitude / 72);

  select coalesce(max(run.max_altitude), 0) into v_previous_best
  from public.birre_up_runs run
  where run.user_id = v_user;
  v_personal_record := p_max_altitude > v_previous_best;

  -- Daily zone cap uses the highest zone already reached today, not this run's
  -- own total, so replaying a zone yields no extra Birre.
  select coalesce(max(run.zones_completed), 0) into v_previous_zones_today
  from public.birre_up_runs run
  where run.user_id = v_user
    and private.zurich_date(run.finished_at) = v_today;
  v_new_zones := greatest(v_zones_completed - v_previous_zones_today, 0);

  select coalesce(sum(transaction.amount), 0)::integer into v_zone_today
  from public.point_transactions transaction
  where transaction.user_id = v_user
    and transaction.reason = 'birre_up_zone'
    and private.zurich_date(transaction.created_at) = v_today;

  v_record_eligible := p_duration_ms >= 60000
    and v_personal_record
    and not exists (
      select 1
      from public.point_transactions transaction
      where transaction.user_id = v_user
        and transaction.reason = 'birre_up_record'
        and private.zurich_date(transaction.created_at) = v_today
    );

  if p_duration_ms >= 60000 then
    v_zone_birre := least(v_new_zones * 5, greatest(25 - v_zone_today, 0));
  end if;
  if v_record_eligible then
    v_record_birre := 10;
  end if;

  insert into public.birre_up_runs (
    user_id, client_run_id, max_altitude, duration_ms, salsicce, falls,
    zones_completed, personal_record, birre_awarded
  )
  values (
    v_user, p_client_run_id, p_max_altitude, p_duration_ms, p_salsicce, p_falls,
    v_zones_completed, v_personal_record, v_zone_birre + v_record_birre
  )
  returning * into v_run;

  if v_zone_birre > 0 then
    perform private.record_point(
      v_user,
      v_zone_birre,
      'birre_up_zone',
      v_run.source_id,
      format('Birre Up! · %s zona(e) scalata(e)', v_new_zones),
      null,
      null
    );
  end if;

  if v_record_birre > 0 then
    perform private.record_point(
      v_user,
      v_record_birre,
      'birre_up_record',
      v_run.id,
      format('Birre Up! · record personale %s m', p_max_altitude),
      null,
      null
    );
  end if;

  return jsonb_build_object(
    'runId', v_run.id,
    'maxAltitude', v_run.max_altitude,
    'durationMs', v_run.duration_ms,
    'salsicce', v_run.salsicce,
    'falls', v_run.falls,
    'zonesCompleted', v_run.zones_completed,
    'personalRecord', v_run.personal_record,
    'birreAwarded', v_run.birre_awarded,
    'duplicate', false
  );
end;
$$;

revoke all on function public.submit_birre_up_run(uuid, integer, integer, integer, integer) from public;
grant execute on function public.submit_birre_up_run(uuid, integer, integer, integer, integer) to authenticated;

create or replace function public.birre_up_leaderboard()
returns table (
  user_id uuid,
  display_name text,
  best_altitude integer,
  best_time_ms integer,
  salsicce integer,
  "position" bigint,
  is_viewer boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return query
  with best as (
    select
      run.user_id,
      max(run.max_altitude) as best_altitude,
      min(case when run.max_altitude = best_max.best_altitude then run.duration_ms end) as best_time_ms,
      sum(run.salsicce)::integer as salsicce
    from public.birre_up_runs run
    join (
      select best.user_id, max(best.max_altitude) as best_altitude
      from public.birre_up_runs as best
      group by best.user_id
    ) best_max
      on best_max.user_id = run.user_id
    group by run.user_id, best_max.best_altitude
  ),
  scored as (
    select
      member.user_id,
      profile.display_name,
      coalesce(best.best_altitude, 0)::integer as best_altitude,
      best.best_time_ms,
      coalesce(best.salsicce, 0) as salsicce
    from public.memberships member
    join public.profiles profile on profile.id = member.user_id
    left join best on best.user_id = member.user_id
    where member.status = 'active'
  )
  select
    scored.user_id,
    scored.display_name,
    scored.best_altitude,
    scored.best_time_ms,
    scored.salsicce,
    dense_rank() over (
      order by scored.best_altitude desc, scored.best_time_ms asc nulls last
    ) as "position",
    scored.user_id = (select auth.uid())
  from scored
  order by "position", scored.display_name;
end;
$$;

revoke all on function public.birre_up_leaderboard() from public;
grant execute on function public.birre_up_leaderboard() to authenticated;

alter table public.birre_up_runs enable row level security;

revoke all on table public.birre_up_runs from anon, authenticated;
grant select on table public.birre_up_runs to authenticated;

create policy birre_up_runs_select_own
  on public.birre_up_runs
  for select
  to authenticated
  using (user_id = (select auth.uid()) and private.is_active_member());
