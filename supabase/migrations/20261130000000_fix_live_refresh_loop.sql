-- Row-level triggers only: a statement-level trigger fired even on
-- INSERT ... ON CONFLICT DO NOTHING. ensure_current_team_week() runs that
-- statement on every Home/Play load, so the tick bumped, Realtime asked every
-- open tab to refresh, and each refresh bumped the tick again.
--
-- Row-level triggers fire only when a row actually changes, which keeps every
-- signal meaningful while preserving the debounced refresh in the client.

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'daily_participations',
    'daily_memes',
    'daily_meme_votes',
    'daily_pool_entries',
    'daily_pool_state',
    'team_challenge_entries',
    'team_challenge_state',
    'team_challenge_submissions',
    'team_weeks',
    'team_assignments',
    'game_intesa_rounds',
    'events',
    'event_responses',
    'event_checkins',
    'event_checkin_codes',
    'profiles',
    'seasons',
    'season_badges',
    'memberships',
    'invitations',
    'invitation_redemptions',
    'group_settings',
    'recap_views'
  ]
  loop
    execute format(
      'drop trigger if exists group_activity_%1$I on public.%1$I',
      table_name
    );
    execute format(
      'create trigger group_activity_%1$I after insert or update or delete on public.%1$I for each row execute function private.touch_group_activity()',
      table_name
    );
  end loop;
end;
$$;
