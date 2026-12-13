-- Birre Calde — one-time launch cleanup of past play history
--
-- Decision (13 December 2026): before presenting the app to the group, remove
-- concluded games, past events and every retired pool proposal from the
-- hosted project. The cutoff is fixed in Europe/Zurich terms so this migration
-- is idempotent and does nothing on a freshly reset local database.
--
-- Deliberately kept: today's activity, the current team week, Cronache
-- journals, Bacheca photos, the Birre ledger, seasons, badges and streaks.
-- Cascades clear game/event children; ledger rows keep their source id only
-- as an audit reference (they have no foreign key to the deleted rows).

do $$
declare
  v_cutoff timestamptz := timestamptz '2026-12-13 00:00:00+01:00';
begin
  -- Every withdrawn proposal, including ones already drawn. The referenced
  -- activity/week snapshots become orphaned by design in the previous
  -- migration and keep their own copy of the played content.
  delete from public.daily_pool_entries where status = 'withdrawn';
  delete from public.team_challenge_entries where status = 'withdrawn';

  -- Concluded special games; live games and pending invitations stay.
  delete from public.special_games
  where created_at < v_cutoff
    and status not in ('inviting', 'active');

  -- Confessionale games are separate from special_games.
  delete from public.confession_games
  where created_at < v_cutoff
    and status = 'closed';

  -- Past events and their RSVPs/check-ins; upcoming events stay.
  delete from public.events
  where coalesce(ends_at, starts_at) < v_cutoff;
end;
$$;
