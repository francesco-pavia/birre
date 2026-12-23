-- Birrevision — award points for artist-only guesses and give players a
-- readable reveal window between songs.

-- Existing games keep their snapshotted rules; add the artist-only award.
update public.birrevision_games
set rules = rules || '{"artistOnly": 50}'::jsonb
where not (rules ? 'artistOnly');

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
      when v_artist_correct then coalesce((v_game.rules ->> 'artistOnly')::integer, 50)
      else (v_game.rules ->> 'wrong')::integer
    end;
    v_bonus := case
      when (v_title_correct or v_artist_correct) and v_answer.response_ms < v_speed_window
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

-- Hold the revealed answer on screen for a few extra seconds before the next
-- clip's countdown starts, so every player can read the result.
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

  v_start := now() + make_interval(secs => p_game.lead_seconds + 5);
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
