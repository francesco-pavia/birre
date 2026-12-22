-- Birrevision — playability fixes:
-- 1. Server deadlines have microsecond precision while JS timestamps carry
--    milliseconds, so exact timestamptz equality rejected legitimate client
--    advance calls. Compare with a small tolerance instead.
-- 2. Active members can discover and join open lobbies directly, without a
--    room code.

create or replace function public.birrevision_advance_if_due(
  p_game_id uuid,
  p_round_id uuid,
  p_deadline timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_round public.birrevision_rounds;
  v_matches boolean;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;
  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase <> 'playing' then
    return public.birrevision_get_state(p_game_id);
  end if;

  select round.* into v_round from public.birrevision_rounds round
  where round.id = p_round_id and round.game_id = p_game_id;
  if v_round.id is null or p_deadline is null then
    return public.birrevision_get_state(p_game_id);
  end if;

  select (
    abs(extract(epoch from (p_deadline - v_round.start_at))) <= 0.05
    or abs(extract(epoch from (p_deadline - v_round.reveal_at))) <= 0.05
  ) into v_matches;
  if not v_matches then
    return public.birrevision_get_state(p_game_id);
  end if;

  perform private.birrevision_advance_due(p_game_id);
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_advance_if_due(uuid, uuid, timestamptz) from public;
grant execute on function public.birrevision_advance_if_due(uuid, uuid, timestamptz) to authenticated;

create or replace function public.birrevision_open_lobbies()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', game.game_id,
    'title', game.title,
    'hostName', coalesce(profile.display_name, 'Giocatore'),
    'players', (select count(*)::int from public.birrevision_players player where player.game_id = game.game_id),
    'roundsTotal', game.rounds_total,
    'minPlayers', game.min_players,
    'categories', game.categories,
    'createdAt', game.created_at
  ) order by game.created_at desc), '[]'::jsonb)
  from public.birrevision_games game
  left join public.profiles profile on profile.id = game.host_id
  where game.phase = 'lobby'
    and (select private.is_active_member());
$$;

revoke all on function public.birrevision_open_lobbies() from public;
grant execute on function public.birrevision_open_lobbies() to authenticated;

create or replace function public.birrevision_join_room(p_game_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_count integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_game_id::text));
  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  if v_game.game_id is null then
    raise exception 'Stanza non trovata' using errcode = '22023';
  end if;
  if v_game.phase <> 'lobby' then
    raise exception 'La partita è già iniziata' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.birrevision_players player
    where player.game_id = p_game_id and player.user_id = v_user
  ) then
    return p_game_id;
  end if;

  select count(*) into v_count
  from public.birrevision_players player where player.game_id = p_game_id;
  if v_count >= 8 then
    raise exception 'La stanza è piena' using errcode = '55000';
  end if;

  insert into public.game_participants (game_id, user_id)
  values (p_game_id, v_user)
  on conflict (game_id, user_id) do nothing;
  insert into public.birrevision_players (game_id, user_id, ready, last_seen_at)
  values (p_game_id, v_user, false, now());

  perform private.birrevision_log(p_game_id, 'player_joined', null,
    jsonb_build_object('userId', v_user));
  return p_game_id;
end;
$$;

revoke all on function public.birrevision_join_room(uuid) from public;
grant execute on function public.birrevision_join_room(uuid) to authenticated;
