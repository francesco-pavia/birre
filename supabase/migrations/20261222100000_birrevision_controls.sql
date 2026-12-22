-- Birrevision — host cancellation and player leave during an active match,
-- plus longer 30-second development clips.

create or replace function public.birrevision_cancel_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  v_game := private.birrevision_lock(p_game_id);
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può annullare la partita' using errcode = '42501';
  end if;
  if v_game.phase not in ('lobby', 'playing', 'paused') then
    raise exception 'La partita è già terminata' using errcode = '55000';
  end if;

  if v_game.current_round_id is not null and v_game.phase = 'playing' then
    insert into public.birrevision_round_events (round_id, kind)
    values (v_game.current_round_id, 'void')
    on conflict (round_id, kind) do nothing;
    update public.birrevision_rounds
    set status = 'voided' where id = v_game.current_round_id;
    delete from public.birrevision_answers where round_id = v_game.current_round_id;
  end if;
  update public.birrevision_rounds
  set status = 'voided'
  where game_id = p_game_id and status in ('upcoming', 'scheduled');

  update public.birrevision_games
  set phase = 'cancelled', current_round_id = null, paused_at = null, voided_round_id = null
  where game_id = p_game_id;
  update public.special_games set status = 'cancelled' where id = p_game_id;
  perform private.birrevision_log(p_game_id, 'game_cancelled', null,
    jsonb_build_object('by', v_user));
end;
$$;

revoke all on function public.birrevision_cancel_game(uuid) from public;
grant execute on function public.birrevision_cancel_game(uuid) to authenticated;

create or replace function public.birrevision_leave_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_remaining integer;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase in ('finished', 'cancelled', 'voided') then
    raise exception 'La partita è già terminata' using errcode = '55000';
  end if;
  if v_game.phase = 'lobby' then
    perform public.birrevision_leave(p_game_id);
    return;
  end if;

  -- A player who leaves mid-round cannot be scored for that un-revealed round.
  delete from public.birrevision_answers answer
  where answer.game_id = p_game_id
    and answer.user_id = v_user
    and exists (
      select 1 from public.birrevision_rounds round
      where round.id = answer.round_id and round.status <> 'revealed'
    );
  delete from public.game_participants where game_id = p_game_id and user_id = v_user;
  delete from public.birrevision_players where game_id = p_game_id and user_id = v_user;
  perform private.birrevision_log(p_game_id, 'player_left', null,
    jsonb_build_object('userId', v_user));

  select count(*) into v_remaining
  from public.birrevision_players player where player.game_id = p_game_id;
  if v_remaining = 0 then
    update public.birrevision_games
    set phase = 'cancelled', current_round_id = null, paused_at = null, voided_round_id = null
    where game_id = p_game_id;
    update public.special_games set status = 'cancelled' where id = p_game_id;
    perform private.birrevision_log(p_game_id, 'game_cancelled', null,
      jsonb_build_object('reason', 'no_players_left'));
  elsif v_game.host_id = v_user then
    perform private.birrevision_elect_host(p_game_id, v_user);
  end if;
end;
$$;

revoke all on function public.birrevision_leave_game(uuid) from public;
grant execute on function public.birrevision_leave_game(uuid) to authenticated;

-- The generated public-domain dev clips are now 30 seconds long.
update public.birrevision_songs
set clip_duration_seconds = 30
where clip_path like '/birrevision/audio/brv-%';
