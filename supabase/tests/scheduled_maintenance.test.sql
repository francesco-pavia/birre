-- Scheduled maintenance and Realtime publication wiring (pgTAP).
-- Run with: supabase test db
--
-- The whole file runs in one transaction and rolls back.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

select ok(
  exists (
    select 1
    from pg_proc
    where proname = 'run_due_maintenance'
      and pronamespace = 'public'::regnamespace
  ),
  'the scheduled maintenance function exists'
);

select is(
  (select count(*)::int
   from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename = any(array[
       'daily_activities', 'team_week_challenges', 'team_score_transactions',
       'team_challenge_contributions', 'special_games', 'game_invitations',
       'game_participants'
     ])),
  7,
  'all shared tables are published for Realtime'
);

select is(
  (select count(*)::int
   from cron.job
   where jobname in (
     'birre-due-maintenance', 'birre-cron-history-cleanup', 'birre-push-flush'
   )),
  3,
  'maintenance, history and push-flush cron jobs are scheduled'
);

select * from finish();
rollback;
