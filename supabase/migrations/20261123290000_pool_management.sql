-- Birre Calde — pool entry management
--
-- Creators may edit or withdraw their own entries until the first draw, after
-- which the entry is locked. Administrators may withdraw any entry from future
-- draws without changing the activity/week history that references it.
-- Withdrawing the last active entry of a type is always blocked so a draw never
-- loses its only candidate; add a replacement first.
--
-- Photo entries cannot be edited in place because the image and hidden date are
-- inseparable: withdraw and re-submit instead.

create or replace function private.pool_kind_count(p_kind text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*)::integer
    from public.daily_pool_entries entry
    where entry.status = 'active' and entry.kind::text = p_kind
  ) + (
    select count(*)::integer
    from public.team_challenge_entries entry
    where entry.status = 'active' and entry.kind::text = p_kind
  );
$$;

revoke all on function private.pool_kind_count(text) from public;
grant execute on function private.pool_kind_count(text) to service_role;

-- ---------------------------------------------------------------------------
-- Daily pool entries
-- ---------------------------------------------------------------------------

create or replace function public.edit_daily_pool_entry(
  p_entry_id uuid,
  p_title text,
  p_options text[],
  p_objective text,
  p_unit text,
  p_target numeric,
  p_reward integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.daily_pool_entries%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_options text[];
  v_objective text := btrim(coalesce(p_objective, ''));
  v_unit text := nullif(btrim(coalesce(p_unit, '')), '');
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
    raise exception 'Only the creator can edit this entry' using errcode = '42501';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is withdrawn' using errcode = '55000';
  end if;

  if v_entry.drawn_cycle is not null then
    raise exception 'Entry has already been drawn and is locked'
      using errcode = '55000';
  end if;

  if char_length(v_title) < 5 or char_length(v_title) > 140 then
    raise exception 'Title must be between 5 and 140 characters'
      using errcode = '22023';
  end if;

  if v_entry.kind = 'photo' then
    raise exception 'Photo entries must be withdrawn and re-submitted'
      using errcode = '22023';
  elsif v_entry.kind = 'poll' then
    v_options := array(
      select btrim(option)
      from unnest(coalesce(p_options, '{}'::text[])) as option
      where btrim(option) <> ''
    );

    if coalesce(array_length(v_options, 1), 0) < 2
      or array_length(v_options, 1) > 6
    then
      raise exception 'A poll needs between 2 and 6 options' using errcode = '22023';
    end if;

    if (select count(distinct lower(option)) from unnest(v_options) as option)
        <> array_length(v_options, 1) then
      raise exception 'Poll options must be distinct' using errcode = '22023';
    end if;

    update public.daily_pool_entries
    set title = v_title, options = v_options
    where id = p_entry_id;
  else
    if char_length(v_objective) < 5 or char_length(v_objective) > 140 then
      raise exception 'Objective must be between 5 and 140 characters'
        using errcode = '22023';
    end if;

    if p_reward is null or p_reward not in (25, 50, 100) then
      raise exception 'Reward must be 25, 50, or 100 Birre' using errcode = '22023';
    end if;

    if v_entry.challenge_form = 'numeric' then
      if v_unit is null or char_length(v_unit) > 20 then
        raise exception 'A numeric objective needs a unit of at most 20 characters'
          using errcode = '22023';
      end if;

      if p_target is null or p_target <= 0 then
        raise exception 'A numeric objective needs a positive target'
          using errcode = '22023';
      end if;
    else
      if v_unit is not null or p_target is not null then
        raise exception 'A task objective cannot carry a unit or target'
          using errcode = '22023';
      end if;
    end if;

    update public.daily_pool_entries
    set title = v_objective,
        challenge_objective = v_objective,
        challenge_unit = case when v_entry.challenge_form = 'numeric' then v_unit end,
        challenge_target = case when v_entry.challenge_form = 'numeric' then p_target end,
        challenge_reward = p_reward
    where id = p_entry_id;
  end if;
end;
$$;

revoke all on function public.edit_daily_pool_entry(uuid, text, text[], text, text, numeric, integer) from public;
grant execute on function public.edit_daily_pool_entry(uuid, text, text[], text, text, numeric, integer) to authenticated;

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
  set status = 'withdrawn'
  where id = p_entry_id;
end;
$$;

revoke all on function public.withdraw_daily_pool_entry(uuid) from public;
grant execute on function public.withdraw_daily_pool_entry(uuid) to authenticated;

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
  set status = 'withdrawn'
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_withdraw_daily_pool_entry(uuid) from public;
grant execute on function public.admin_withdraw_daily_pool_entry(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Team pool entries
-- ---------------------------------------------------------------------------

create or replace function public.edit_team_pool_entry(
  p_entry_id uuid,
  p_objective text,
  p_unit text,
  p_target numeric,
  p_require_all_members boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.team_challenge_entries%rowtype;
  v_objective text := btrim(coalesce(p_objective, ''));
  v_unit text := nullif(btrim(coalesce(p_unit, '')), '');
  v_require_all boolean := coalesce(p_require_all_members, false);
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
    raise exception 'Only the creator can edit this entry' using errcode = '42501';
  end if;

  if v_entry.status <> 'active' then
    raise exception 'Entry is withdrawn' using errcode = '55000';
  end if;

  if v_entry.drawn_cycle is not null then
    raise exception 'Entry has already been drawn and is locked'
      using errcode = '55000';
  end if;

  if char_length(v_objective) < 5 or char_length(v_objective) > 140 then
    raise exception 'Objective must be between 5 and 140 characters'
      using errcode = '22023';
  end if;

  if v_entry.kind = 'head_to_head' then
    if v_unit is null or char_length(v_unit) > 20 then
      raise exception 'A numeric objective needs a unit of at most 20 characters'
        using errcode = '22023';
    end if;

    update public.team_challenge_entries
    set objective = v_objective, unit = v_unit, require_all_members = false
    where id = p_entry_id;
  elsif v_entry.form = 'numeric' then
    if v_unit is null or char_length(v_unit) > 20 then
      raise exception 'A numeric objective needs a unit of at most 20 characters'
        using errcode = '22023';
    end if;

    if p_target is null or p_target <= 0 then
      raise exception 'A numeric objective needs a positive target'
        using errcode = '22023';
    end if;

    update public.team_challenge_entries
    set objective = v_objective, unit = v_unit, target = p_target,
        require_all_members = v_require_all
    where id = p_entry_id;
  else
    if v_unit is not null or p_target is not null then
      raise exception 'A task objective cannot carry a unit or target'
        using errcode = '22023';
    end if;

    update public.team_challenge_entries
    set objective = v_objective, require_all_members = v_require_all
    where id = p_entry_id;
  end if;
end;
$$;

revoke all on function public.edit_team_pool_entry(uuid, text, text, numeric, boolean) from public;
grant execute on function public.edit_team_pool_entry(uuid, text, text, numeric, boolean) to authenticated;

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
  set status = 'withdrawn'
  where id = p_entry_id;
end;
$$;

revoke all on function public.withdraw_team_pool_entry(uuid) from public;
grant execute on function public.withdraw_team_pool_entry(uuid) to authenticated;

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
  set status = 'withdrawn'
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_withdraw_team_pool_entry(uuid) from public;
grant execute on function public.admin_withdraw_team_pool_entry(uuid) to authenticated;

-- Administrator view of both pools.
create or replace function public.list_admin_pool_entries()
returns table(
  source text,
  entry_id uuid,
  kind text,
  label text,
  author text,
  status public.pool_entry_status,
  drawn_cycle integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  return query
  select 'daily'::text, entry.id, entry.kind::text,
         coalesce(entry.challenge_objective, entry.title),
         coalesce(profile.display_name, 'Membro'),
         entry.status, entry.drawn_cycle, entry.created_at
  from public.daily_pool_entries entry
  left join public.profiles profile on profile.id = entry.created_by
  union all
  select 'team'::text, entry.id, entry.kind::text,
         entry.objective,
         coalesce(profile.display_name, 'Membro'),
         entry.status, entry.drawn_cycle, entry.created_at
  from public.team_challenge_entries entry
  left join public.profiles profile on profile.id = entry.created_by
  order by created_at desc;
end;
$$;

revoke all on function public.list_admin_pool_entries() from public;
grant execute on function public.list_admin_pool_entries() to authenticated;
