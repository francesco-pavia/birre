-- Birrevision — scheduled rounds, client-triggered but server-authoritative
-- transitions, answer validation and scoring. Deadlines are always stored on
-- the server; a client only asks "is this due?" and receives current state.

-- Snapshot the next round's clip window and publish its absolute timestamps.
create or replace function private.birrevision_schedule_next(p_game public.birrevision_games)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.birrevision_rounds;
  v_offset numeric(8, 3);
  v_duration numeric(8, 3);
  v_start timestamptz;
  v_reveal timestamptz;
begin
  select round.* into v_round
  from public.birrevision_rounds round
  where round.game_id = p_game.game_id and round.status = 'upcoming'
  order by round.round_no
  limit 1;
  if v_round.id is null then
    return;
  end if;

  select song.clip_offset_seconds, song.clip_duration_seconds
  into v_offset, v_duration
  from public.birrevision_songs song where song.id = v_round.song_id;

  v_start := now() + make_interval(secs => p_game.lead_seconds);
  v_reveal := v_start + make_interval(secs => p_game.answer_seconds);

  update public.birrevision_rounds
  set status = 'scheduled', start_at = v_start, reveal_at = v_reveal,
      clip_offset_seconds = v_offset, clip_duration_seconds = v_duration
  where id = v_round.id;

  update public.birrevision_games
  set current_round_id = v_round.id
  where game_id = p_game.game_id;

  perform private.birrevision_log(p_game.game_id, 'round_scheduled', v_round.id,
    jsonb_build_object(
      'roundNo', v_round.round_no, 'startAt', v_start, 'revealAt', v_reveal
    ));
end;
$$;

revoke all on function private.birrevision_schedule_next(public.birrevision_games) from public;
grant execute on function private.birrevision_schedule_next(public.birrevision_games) to service_role;

-- Scoring happens once per round, at/after the server reveal deadline. Speed
-- is stored at submission time so a later pause/resume cannot distort it.
create or replace function private.birrevision_score_round(p_round public.birrevision_rounds)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_song public.birrevision_songs;
  v_answer public.birrevision_answers;
  v_title_correct boolean;
  v_artist_correct boolean;
  v_base integer;
  v_bonus integer;
  v_awarded integer;
  v_speed_window integer;
  v_speed_max integer;
begin
  select game.* into v_game from public.birrevision_games game where game.game_id = p_round.game_id;
  select song.* into v_song from public.birrevision_songs song where song.id = p_round.song_id;
  v_speed_window := greatest((v_game.rules ->> 'speedWindowSeconds')::integer, 1) * 1000;
  v_speed_max := greatest((v_game.rules ->> 'speedBonusMax')::integer, 0);

  for v_answer in
    select answer.* from public.birrevision_answers answer where answer.round_id = p_round.id
  loop
    v_title_correct := private.birrevision_matches(
      v_answer.title_normalized, v_song.title, v_song.title_aliases
    );
    v_artist_correct := private.birrevision_matches(
      v_answer.artist_normalized, v_song.artist, v_song.artist_aliases
    );

    v_base := case
      when v_title_correct and v_artist_correct then (v_game.rules ->> 'titleBoth')::integer
      when v_title_correct then (v_game.rules ->> 'titleOnly')::integer
      else (v_game.rules ->> 'wrong')::integer
    end;
    v_bonus := case
      when v_title_correct and v_answer.response_ms < v_speed_window
        then greatest(round(v_speed_max::numeric
          * (1 - v_answer.response_ms::numeric / v_speed_window))::integer, 0)
      else 0
    end;
    v_awarded := greatest(v_base + v_bonus, 0);

    update public.birrevision_answers
    set title_correct = v_title_correct, artist_correct = v_artist_correct,
        salsicce_awarded = v_awarded
    where id = v_answer.id;

    update public.birrevision_players
    set salsicce = salsicce + v_awarded,
        answered_count = answered_count + 1,
        response_ms_total = response_ms_total + v_answer.response_ms
    where game_id = p_round.game_id and user_id = v_answer.user_id;
  end loop;
end;
$$;

revoke all on function private.birrevision_score_round(public.birrevision_rounds) from public;
grant execute on function private.birrevision_score_round(public.birrevision_rounds) to service_role;

-- The single transition entry point. Clients, reconnection sync and cron all
-- call this; the primary key on birrevision_round_events makes it idempotent.
create or replace function private.birrevision_advance_due(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_round public.birrevision_rounds;
  v_title text;
  v_artist text;
begin
  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase <> 'playing' or v_game.current_round_id is null then
    return;
  end if;

  select round.* into v_round from public.birrevision_rounds round
  where round.id = v_game.current_round_id;

  if v_round.status = 'scheduled' and now() >= v_round.start_at then
    insert into public.birrevision_round_events (round_id, kind)
    values (v_round.id, 'start')
    on conflict (round_id, kind) do nothing;
    if found then
      update public.birrevision_rounds set status = 'playing' where id = v_round.id;
      perform private.birrevision_log(p_game_id, 'round_started', v_round.id,
        jsonb_build_object('roundNo', v_round.round_no));
      v_round.status := 'playing';
    end if;
  end if;

  if v_round.status = 'playing' and now() >= v_round.reveal_at then
    insert into public.birrevision_round_events (round_id, kind)
    values (v_round.id, 'reveal')
    on conflict (round_id, kind) do nothing;
    if found then
      perform private.birrevision_score_round(v_round);
      update public.birrevision_rounds set status = 'revealed' where id = v_round.id;
      select song.title, song.artist into v_title, v_artist
      from public.birrevision_songs song where song.id = v_round.song_id;
      perform private.birrevision_log(p_game_id, 'round_revealed', v_round.id,
        jsonb_build_object(
          'roundNo', v_round.round_no,
          'title', v_title, 'artist', v_artist
        ));

      if exists (
        select 1 from public.birrevision_rounds round
        where round.game_id = p_game_id and round.status = 'upcoming'
      ) then
        perform private.birrevision_schedule_next(v_game);
      else
        select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
        perform private.birrevision_finish(v_game);
      end if;
    end if;
  end if;
end;
$$;

revoke all on function private.birrevision_advance_due(uuid) from public;
grant execute on function private.birrevision_advance_due(uuid) to service_role;

create or replace function public.birrevision_start(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_songs uuid[];
  v_index integer;
begin
  v_game := private.birrevision_lock(p_game_id);
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può avviare la partita' using errcode = '42501';
  end if;
  if v_game.phase <> 'lobby' then
    raise exception 'La partita è già iniziata' using errcode = '55000';
  end if;
  if (select status from public.special_games where id = p_game_id) <> 'inviting' then
    raise exception 'La partita non è più disponibile' using errcode = '55000';
  end if;

  if (select count(*) from public.birrevision_players player where player.game_id = p_game_id)
     < v_game.min_players then
    raise exception 'Non ci sono abbastanza giocatori' using errcode = '55000';
  end if;

  select array(
    select song.id
    from public.birrevision_songs song
    join public.birrevision_categories category on category.id = song.category_id
    where song.active and category.active and category.slug = any(v_game.categories)
    order by encode(extensions.gen_random_bytes(8), 'hex')
  ) into v_songs;
  if coalesce(array_length(v_songs, 1), 0) = 0 then
    raise exception 'Nessuna canzone disponibile per le categorie scelte' using errcode = '55000';
  end if;

  for v_index in 1..v_game.rounds_total loop
    insert into public.birrevision_rounds (game_id, round_no, song_id)
    values (
      p_game_id, v_index,
      v_songs[((v_index - 1) % array_length(v_songs, 1)) + 1]
    );
  end loop;

  update public.birrevision_games
  set phase = 'playing', started_at = now(), current_round_id = null
  where game_id = p_game_id;
  update public.special_games set status = 'active' where id = p_game_id;

  perform private.birrevision_log(p_game_id, 'game_started', null,
    jsonb_build_object('rounds', v_game.rounds_total));

  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  perform private.birrevision_schedule_next(v_game);
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_start(uuid) from public;
grant execute on function public.birrevision_start(uuid) to authenticated;

create or replace function public.birrevision_submit_answer(
  p_game_id uuid,
  p_round_id uuid,
  p_title text,
  p_artist text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_round public.birrevision_rounds;
  v_title text := private.birrevision_normalize(p_title);
  v_artist text := private.birrevision_normalize(p_artist);
  v_response_ms integer;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;
  if v_title = '' or v_artist = '' then
    raise exception 'Inserisci titolo e artista' using errcode = '22023';
  end if;

  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase <> 'playing' then
    raise exception 'La partita non è in corso' using errcode = '55000';
  end if;

  select round.* into v_round from public.birrevision_rounds round
  where round.id = p_round_id and round.game_id = p_game_id;
  if v_round.id is null or v_round.status <> 'playing' then
    raise exception 'Questo round non è aperto' using errcode = '55000';
  end if;
  if now() < v_round.start_at or now() >= v_round.reveal_at then
    raise exception 'Il tempo per rispondere è finito' using errcode = '55000';
  end if;

  v_response_ms := greatest(floor(extract(epoch from (now() - v_round.start_at)) * 1000)::integer, 0);

  insert into public.birrevision_answers (
    game_id, round_id, user_id, title_input, artist_input,
    title_normalized, artist_normalized, response_ms
  ) values (
    p_game_id, p_round_id, v_user, btrim(p_title), btrim(p_artist),
    v_title, v_artist, v_response_ms
  )
  on conflict (round_id, user_id) do nothing;

  -- A second submission is silently ignored; it cannot improve the score.
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_submit_answer(uuid, uuid, text, text) from public;
grant execute on function public.birrevision_submit_answer(uuid, uuid, text, text) to authenticated;

-- Recovery path for missed Realtime events, reconnects and cold loads.
create or replace function public.birrevision_sync(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
begin
  if v_user is null or not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  -- Arriving players are connected before host election considers them.
  perform pg_advisory_xact_lock(hashtext(p_game_id::text));
  update public.birrevision_players
  set last_seen_at = now()
  where game_id = p_game_id and user_id = v_user;

  perform private.birrevision_advance_due(p_game_id);
  perform private.birrevision_elect_host(p_game_id, null);

  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  if v_game.phase = 'paused' and exists (
    select 1 from public.birrevision_players player
    where player.game_id = p_game_id
      and player.last_seen_at > now() - make_interval(secs => v_game.heartbeat_timeout_seconds)
  ) then
    perform private.birrevision_resume(p_game_id);
  end if;

  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_sync(uuid) from public;
grant execute on function public.birrevision_sync(uuid) to authenticated;

-- Primary transition entry point used by every connected client at the stored
-- deadline. It never trusts the client's clock: an early or stale request just
-- returns current state, and the server decides whether the deadline passed.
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
  if v_round.id is null or p_deadline is null
     or (p_deadline <> v_round.start_at and p_deadline <> v_round.reveal_at)
     or now() < p_deadline then
    return public.birrevision_get_state(p_game_id);
  end if;

  perform private.birrevision_advance_due(p_game_id);
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_advance_if_due(uuid, uuid, timestamptz) from public;
grant execute on function public.birrevision_advance_if_due(uuid, uuid, timestamptz) to authenticated;
