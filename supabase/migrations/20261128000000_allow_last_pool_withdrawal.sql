-- Birre Calde — allow withdrawing the last entry of a pool type
--
-- Decision (28 November 2026): a creator or administrator may withdraw the
-- last active entry of any daily or team pool type. An empty type is simply
-- skipped by the draw until a new eligible entry is submitted; the draw does
-- not fail and previously drawn activities keep their snapshots.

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

  update public.team_challenge_entries
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_entry_id;
end;
$$;

-- No withdrawal path needs the per-type minimum any more.
drop function if exists private.pool_kind_count(text);
