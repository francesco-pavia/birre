-- Birre Calde — administrators can permanently erase retired pool proposals
--
-- A withdrawn proposal currently stays in the pool list until the three-day
-- prune removes it, and a withdrawn proposal that was already drawn is kept
-- forever for history. Administrators now get an explicit, confirmed erase for
-- any withdrawn proposal, including drawn ones.
--
-- The drawn activity/team-week keeps its own snapshot (title, options,
-- objective, form, evidence), so erasing the source proposal must not delete
-- played history: both references become nullable and are cleared on delete.

alter table public.daily_activities
  drop constraint daily_activities_pool_entry_id_fkey;

alter table public.daily_activities
  alter column pool_entry_id drop not null;

alter table public.daily_activities
  add constraint daily_activities_pool_entry_id_fkey
  foreign key (pool_entry_id) references public.daily_pool_entries (id)
  on delete set null;

alter table public.team_week_challenges
  drop constraint team_week_challenges_pool_entry_id_fkey;

alter table public.team_week_challenges
  alter column pool_entry_id drop not null;

alter table public.team_week_challenges
  add constraint team_week_challenges_pool_entry_id_fkey
  foreign key (pool_entry_id) references public.team_challenge_entries (id)
  on delete set null;

-- ---------------------------------------------------------------------------
-- Trusted erase operation
-- ---------------------------------------------------------------------------

create or replace function public.admin_erase_pool_entry(
  p_entry_id uuid,
  p_source text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.pool_entry_status;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if p_source = 'daily' then
    select entry.status
    into v_status
    from public.daily_pool_entries entry
    where entry.id = p_entry_id
    for update;
  elsif p_source = 'team' then
    select entry.status
    into v_status
    from public.team_challenge_entries entry
    where entry.id = p_entry_id
    for update;
  else
    raise exception 'Invalid pool source' using errcode = '22023';
  end if;

  if v_status is null then
    raise exception 'Entry not found' using errcode = '22023';
  end if;

  if v_status <> 'withdrawn' then
    raise exception 'Only withdrawn entries can be erased' using errcode = '55000';
  end if;

  if p_source = 'daily' then
    delete from public.daily_pool_entries where id = p_entry_id;
  else
    delete from public.team_challenge_entries where id = p_entry_id;
  end if;
end;
$$;

revoke all on function public.admin_erase_pool_entry(uuid, text) from public;
grant execute on function public.admin_erase_pool_entry(uuid, text) to authenticated;
