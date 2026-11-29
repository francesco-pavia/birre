-- Live updates for every game: a shared, content-free signal that any active
-- member can read. Owner-scoped rows (votes, guesses, submissions) stay private;
-- only the version counter changes, so Realtime can ask clients to refresh.

create table public.group_activity_tick (
  id boolean primary key default true check (id),
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.group_activity_tick (id) values (true);

alter table public.group_activity_tick enable row level security;

revoke all on table public.group_activity_tick from anon, authenticated;
grant select on table public.group_activity_tick to authenticated;

create policy group_activity_tick_select_member on public.group_activity_tick
  for select to authenticated
  using ((select private.is_active_member()));

alter publication supabase_realtime add table public.group_activity_tick;

-- SECURITY DEFINER: the member who writes a private row cannot update the tick
-- directly, but the trigger runs with the rights of the function owner.
create or replace function private.touch_group_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.group_activity_tick
  set version = version + 1, updated_at = now()
  where id = true;
  return null;
end;
$$;

revoke all on function private.touch_group_activity() from public, anon, authenticated;

-- Tables that were intentionally not published because their rows are private.
-- Statement-level triggers keep the overhead low; the signal carries no data.
create trigger group_activity_daily_participations
  after insert or update or delete on public.daily_participations
  for each statement execute function private.touch_group_activity();

create trigger group_activity_daily_memes
  after insert or update or delete on public.daily_memes
  for each statement execute function private.touch_group_activity();

create trigger group_activity_daily_meme_votes
  after insert or update or delete on public.daily_meme_votes
  for each statement execute function private.touch_group_activity();

create trigger group_activity_daily_pool_entries
  after insert or update or delete on public.daily_pool_entries
  for each statement execute function private.touch_group_activity();

create trigger group_activity_daily_pool_state
  after insert or update or delete on public.daily_pool_state
  for each statement execute function private.touch_group_activity();

create trigger group_activity_team_challenge_entries
  after insert or update or delete on public.team_challenge_entries
  for each statement execute function private.touch_group_activity();

create trigger group_activity_team_challenge_state
  after insert or update or delete on public.team_challenge_state
  for each statement execute function private.touch_group_activity();

create trigger group_activity_team_challenge_submissions
  after insert or update or delete on public.team_challenge_submissions
  for each statement execute function private.touch_group_activity();

create trigger group_activity_team_weeks
  after insert or update or delete on public.team_weeks
  for each statement execute function private.touch_group_activity();

create trigger group_activity_team_assignments
  after insert or update or delete on public.team_assignments
  for each statement execute function private.touch_group_activity();

create trigger group_activity_game_intesa_rounds
  after insert or update or delete on public.game_intesa_rounds
  for each statement execute function private.touch_group_activity();
