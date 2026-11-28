-- Every table LiveRefresh subscribes to must be published for Realtime (pgTAP).
-- Run with: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

select ok(
  exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = expected.tablename
  ),
  expected.tablename || ' is published for Realtime'
)
from (values
  ('daily_activities'),
  ('team_week_challenges'),
  ('team_score_transactions'),
  ('team_challenge_contributions'),
  ('special_games'),
  ('game_invitations'),
  ('game_participants'),
  ('game_bets'),
  ('game_votes'),
  ('game_ledger_events'),
  ('game_santa_assignments'),
  ('game_santa_guesses'),
  ('game_intesa_state'),
  ('point_transactions')
) as expected(tablename);

select finish();
rollback;
