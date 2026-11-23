-- Birre Calde — scheduled maintenance with Supabase Cron
--
-- Time-based transitions no longer depend on a member opening the app. This
-- enables pg_cron, adds one idempotent maintenance function that calls the
-- existing private sweep/close routines, and schedules it every 30 seconds.
-- A daily job prunes cron run history, which pg_cron never cleans up itself.
--
-- Retail operations that need the Storage API (deleting expired images) stay
-- lazy in the app; this job only handles database state transitions. The lazy
-- calls already in the app remain as a safety net.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.run_due_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_month date;
begin
  -- Game invitations older than 24 hours and bets without an outcome.
  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  -- Daily activities whose window has ended. The next activity is still drawn
  -- lazily on page load, because drawing needs a member session.
  perform private.close_due_daily_activities();

  -- Team weeks ending at Monday 00:00 Zurich.
  for v_week_id in
    select week.id
    from public.team_weeks week
    where week.status = 'open'
      and week.ends_at <= now()
    order by week.starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;

  -- Seasons ending at the last day of the month.
  for v_month in
    select season.month_start
    from public.seasons season
    where season.status = 'active'
      and season.month_end < private.current_zurich_date()
    order by season.month_start
  loop
    perform private.close_season(v_month, now());
  end loop;
end;
$$;

revoke all on function public.run_due_maintenance() from public;
grant execute on function public.run_due_maintenance() to service_role;

-- cron.schedule upserts by job name, so re-applying this is safe.
select cron.schedule(
  'birre-due-maintenance',
  '30 seconds',
  'select public.run_due_maintenance()'
);

select cron.schedule(
  'birre-cron-history-cleanup',
  '0 0 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);

-- Realtime: publish the shared tables whose RLS lets every active member read
-- the rows. Owner-scoped tables (participations, votes, individual ledger)
-- are intentionally excluded; their screens also refresh on focus.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'daily_activities',
    'team_week_challenges',
    'team_score_transactions',
    'team_challenge_contributions',
    'special_games',
    'game_invitations',
    'game_participants'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
