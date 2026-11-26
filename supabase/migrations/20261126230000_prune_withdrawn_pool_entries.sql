-- Birre Calde — time-based cleanup of withdrawn pool proposals
--
-- Decision (26 November 2026): a withdrawn proposal is permanently deleted
-- 7 days after withdrawal. Active and drawn entries are never pruned; drawn
-- rows are also referenced by activity history, so they are kept explicitly.

alter table public.daily_pool_entries add column withdrawn_at timestamptz;
alter table public.team_challenge_entries add column withdrawn_at timestamptz;

create index daily_pool_entries_withdrawn_at_idx
  on public.daily_pool_entries (withdrawn_at)
  where status = 'withdrawn';
create index team_challenge_entries_withdrawn_at_idx
  on public.team_challenge_entries (withdrawn_at)
  where status = 'withdrawn';

-- Existing withdrawn rows have no recorded withdrawal time. Give them a full
-- retention window rather than deleting them on the first pruning run.
update public.daily_pool_entries
set withdrawn_at = now()
where status = 'withdrawn' and withdrawn_at is null;
update public.team_challenge_entries
set withdrawn_at = now()
where status = 'withdrawn' and withdrawn_at is null;

-- ---------------------------------------------------------------------------
-- Record the withdrawal time in every path that withdraws an entry
-- ---------------------------------------------------------------------------

create or replace function public.withdraw_daily_pool_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.daily_pool_entries%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select entry.*
  into v_entry
  from public.daily_pool_entries entry
  where entry.id = p_entry_id
  for update;

  if v_entry.id is null or v_entry.created_by <> v_user then
    raise exception 'Only the creator can withdraw this entry' using errcode = '42501';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is already withdrawn' using errcode = '55000';
  end if;

  if v_entry.drawn_cycle is not null then
    raise exception 'Entry has already been drawn and is locked'
      using errcode = '55000';
  end if;

  if private.pool_kind_count(v_entry.kind::text) <= 1 then
    raise exception 'Add another entry of this type before withdrawing the last one'
      using errcode = '55000';
  end if;

  update public.daily_pool_entries
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_entry_id;
end;
$$;

create or replace function public.admin_withdraw_daily_pool_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.daily_pool_entries%rowtype;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select entry.*
  into v_entry
  from public.daily_pool_entries entry
  where entry.id = p_entry_id
  for update;

  if v_entry.id is null then
    raise exception 'Entry not found' using errcode = '22023';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is already withdrawn' using errcode = '55000';
  end if;

  if private.pool_kind_count(v_entry.kind::text) <= 1 then
    raise exception 'Add another entry of this type before withdrawing the last one'
      using errcode = '55000';
  end if;

  update public.daily_pool_entries
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_entry_id;
end;
$$;

create or replace function public.withdraw_team_pool_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.team_challenge_entries%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select entry.*
  into v_entry
  from public.team_challenge_entries entry
  where entry.id = p_entry_id
  for update;

  if v_entry.id is null or v_entry.created_by <> v_user then
    raise exception 'Only the creator can withdraw this entry' using errcode = '42501';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is already withdrawn' using errcode = '55000';
  end if;

  if v_entry.drawn_cycle is not null then
    raise exception 'Entry has already been drawn and is locked'
      using errcode = '55000';
  end if;

  if private.pool_kind_count(v_entry.kind::text) <= 1 then
    raise exception 'Add another entry of this type before withdrawing the last one'
      using errcode = '55000';
  end if;

  update public.team_challenge_entries
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_entry_id;
end;
$$;

create or replace function public.admin_withdraw_team_pool_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.team_challenge_entries%rowtype;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select entry.*
  into v_entry
  from public.team_challenge_entries entry
  where entry.id = p_entry_id
  for update;

  if v_entry.id is null then
    raise exception 'Entry not found' using errcode = '22023';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is already withdrawn' using errcode = '55000';
  end if;

  if private.pool_kind_count(v_entry.kind::text) <= 1 then
    raise exception 'Add another entry of this type before withdrawing the last one'
      using errcode = '55000';
  end if;

  update public.team_challenge_entries
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_entry_id;
end;
$$;

-- Photo retention withdraws a pool entry when its image is deleted.
create or replace function public.mark_daily_photos_deleted(p_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_paths is null or coalesce(array_length(p_paths, 1), 0) = 0 then
    return;
  end if;

  update public.daily_activities activity
  set photo_path = null
  where activity.photo_path = any(p_paths)
    and activity.kind = 'photo'
    and activity.status = 'closed'
    and activity.closed_at + interval '30 days' <= now();

  update public.daily_pool_entries entry
  set photo_path = null, status = 'withdrawn', withdrawn_at = now()
  where entry.photo_path = any(p_paths)
    and entry.kind = 'photo'
    and exists (
      select 1
      from public.daily_activities activity
      where activity.pool_entry_id = entry.id
        and activity.status = 'closed'
        and activity.closed_at + interval '30 days' <= now()
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduled cleanup
-- ---------------------------------------------------------------------------

create or replace function public.prune_withdrawn_pool_entries()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.daily_pool_entries
  where status = 'withdrawn'
    and drawn_cycle is null
    and withdrawn_at is not null
    and withdrawn_at < now() - interval '7 days';

  delete from public.team_challenge_entries
  where status = 'withdrawn'
    and drawn_cycle is null
    and withdrawn_at is not null
    and withdrawn_at < now() - interval '7 days';
end;
$$;

revoke all on function public.prune_withdrawn_pool_entries() from public, anon, authenticated;
grant execute on function public.prune_withdrawn_pool_entries() to postgres;

select cron.schedule(
  'birre-pool-prune',
  '0 3 * * *',
  'select public.prune_withdrawn_pool_entries()'
);
