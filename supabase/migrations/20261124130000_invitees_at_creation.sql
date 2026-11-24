-- Invitees are chosen while creating a game, not when starting it. Creation
-- functions now accept an array of invitees and a creator-participation flag,
-- so a game and its pending invitations are written in one transaction.

create or replace function private.add_game_invitees(
  p_game_id uuid,
  p_creator uuid,
  p_invitees uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitee uuid;
begin
  if coalesce(array_length(p_invitees, 1), 0) = 0 then
    return;
  end if;

  if exists (
    select 1
    from unnest(p_invitees) as invitee
    where invitee is null
      or invitee = p_creator
      or not exists (
        select 1 from public.memberships member
        where member.user_id = invitee and member.status = 'active'
      )
  ) then
    raise exception 'Invalid invitee' using errcode = '22023';
  end if;

  for v_invitee in select distinct unnest(p_invitees)
  loop
    insert into public.game_invitations (game_id, user_id)
    values (p_game_id, v_invitee)
    on conflict (game_id, user_id) do nothing;
  end loop;
end;
$$;

revoke all on function private.add_game_invitees(uuid, uuid, uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_bet
-- ---------------------------------------------------------------------------

create or replace function public.create_bet(
  p_title text,
  p_options text[],
  p_closes_at timestamptz,
  p_invitees uuid[] default '{}'::uuid[],
  p_creator_plays boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_options text[];
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  v_options := array(
    select btrim(option)
    from unnest(coalesce(p_options, '{}'::text[])) as option
    where btrim(option) <> ''
  );

  if coalesce(array_length(v_options, 1), 0) < 2 or array_length(v_options, 1) > 6 then
    raise exception 'A bet needs between 2 and 6 options' using errcode = '22023';
  end if;

  if (select count(distinct lower(option)) from unnest(v_options) as option)
      <> array_length(v_options, 1) then
    raise exception 'Bet options must be distinct' using errcode = '22023';
  end if;

  if p_closes_at is null
    or p_closes_at <= now()
    or p_closes_at > now() + interval '7 days'
  then
    raise exception 'Closing time must be within seven days' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, options, closes_at)
  values ('bet', v_user, v_title, v_options, p_closes_at)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;

drop function if exists public.create_bet(text, text[], timestamptz);
revoke all on function public.create_bet(text, text[], timestamptz, uuid[], boolean) from public;
grant execute on function public.create_bet(text, text[], timestamptz, uuid[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- create_wheel
-- ---------------------------------------------------------------------------

create or replace function public.create_wheel(
  p_title text,
  p_prize integer,
  p_invitees uuid[] default '{}'::uuid[],
  p_creator_plays boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  if p_prize is null or p_prize < 1 or p_prize > 100 then
    raise exception 'The prize must be between 1 and 100 Birre' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, prize)
  values ('wheel', v_user, v_title, p_prize)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;

drop function if exists public.create_wheel(text, integer);
revoke all on function public.create_wheel(text, integer, uuid[], boolean) from public;
grant execute on function public.create_wheel(text, integer, uuid[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- create_impostor
-- ---------------------------------------------------------------------------

create or replace function public.create_impostor(
  p_title text,
  p_prize integer,
  p_invitees uuid[] default '{}'::uuid[],
  p_creator_plays boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  if p_prize is null or p_prize < 1 or p_prize > 100 then
    raise exception 'The Impostor prize must be between 1 and 100 Birre' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, prize)
  values ('impostor', v_user, v_title, p_prize)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;

drop function if exists public.create_impostor(text, integer);
revoke all on function public.create_impostor(text, integer, uuid[], boolean) from public;
grant execute on function public.create_impostor(text, integer, uuid[], boolean) to authenticated;
