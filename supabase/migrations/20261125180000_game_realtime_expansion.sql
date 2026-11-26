-- Publish the remaining game tables for Realtime. Each table has RLS that
-- scopes rows to their owner, so a member only receives events for rows they
-- can read. The client treats those events purely as a signal to re-fetch
-- through the normal server-rendered path; no row data crosses the socket.

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'game_bets',
    'game_votes',
    'game_ledger_events',
    'game_santa_assignments',
    'game_santa_guesses',
    'point_transactions'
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
