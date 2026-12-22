-- Birrevision — temporary Deezer-backed audio provider.
--
-- Songs whose clip_path starts with 'deezer:' store the provider's 30-second
-- preview URL in the private provider_url column. That column has no client
-- grant: the browser only ever receives an opaque same-origin proxy path
-- (/api/birrevision/clip/<song_id>), and the proxy streams the audio with
-- no-store caching. All other clip paths keep their static dev URL.

alter table public.birrevision_songs
  add column if not exists provider_url text;

create unique index if not exists birrevision_songs_clip_path_key
  on public.birrevision_songs (clip_path);

drop function if exists private.birrevision_clip_url(text);

create or replace function private.birrevision_clip_url(p_song_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when song.id is null then null
    when song.clip_path like 'deezer:%' then '/api/birrevision/clip/' || song.id::text
    else song.clip_path
  end
  from public.birrevision_songs song
  where song.id = p_song_id;
$$;

revoke all on function private.birrevision_clip_url(uuid) from public;
grant execute on function private.birrevision_clip_url(uuid) to service_role;

create or replace function public.birrevision_get_state(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_user uuid := (select auth.uid());
  v_players jsonb;
  v_rounds jsonb;
  v_reveals jsonb;
  v_my_answers jsonb;
  v_visible_answers jsonb;
  v_events jsonb;
  v_host_name text;
  v_my_reward jsonb;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;

  select profile.display_name into v_host_name
  from public.profiles profile where profile.id = v_game.host_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', player.user_id,
    'displayName', coalesce(profile.display_name, 'Giocatore'),
    'ready', player.ready,
    'salsicce', player.salsicce,
    'online', player.last_seen_at is not null
      and player.last_seen_at > now() - make_interval(secs => v_game.heartbeat_timeout_seconds),
    'isHost', player.user_id = v_game.host_id,
    'answeredCount', player.answered_count
  ) order by player.salsicce desc, player.response_ms_total asc, player.user_id), '[]'::jsonb)
  into v_players
  from public.birrevision_players player
  left join public.profiles profile on profile.id = player.user_id
  where player.game_id = p_game_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', round.id,
    'roundNo', round.round_no,
    'status', round.status,
    'startAt', round.start_at,
    'revealAt', round.reveal_at,
    'clipUrl', case
      when round.start_at is not null and round.status <> 'upcoming'
        then private.birrevision_clip_url(song.id) else null end,
    'clipOffsetSeconds', round.clip_offset_seconds,
    'clipDurationSeconds', round.clip_duration_seconds,
    'answerSeconds', v_game.answer_seconds
  ) order by round.round_no), '[]'::jsonb)
  into v_rounds
  from public.birrevision_rounds round
  join public.birrevision_songs song on song.id = round.song_id
  where round.game_id = p_game_id;

  -- The correct answer exists only for rounds the server has already revealed.
  select coalesce(jsonb_object_agg(round.id::text, jsonb_build_object(
    'title', song.title, 'artist', song.artist
  )), '{}'::jsonb)
  into v_reveals
  from public.birrevision_rounds round
  join public.birrevision_songs song on song.id = round.song_id
  where round.game_id = p_game_id and round.status = 'revealed';

  select coalesce(jsonb_object_agg(answer.round_id::text, jsonb_build_object(
    'title', answer.title_input,
    'artist', answer.artist_input,
    'submittedAt', answer.submitted_at
  )), '{}'::jsonb)
  into v_my_answers
  from public.birrevision_answers answer
  where answer.game_id = p_game_id and answer.user_id = v_user;

  select coalesce(jsonb_object_agg(grouped.round_id, grouped.answers), '{}'::jsonb)
  into v_visible_answers
  from (
    select answer.round_id::text as round_id,
           jsonb_agg(jsonb_build_object(
             'userId', answer.user_id,
             'displayName', coalesce(profile.display_name, 'Giocatore'),
             'title', answer.title_input,
             'artist', answer.artist_input,
             'salsicce', answer.salsicce_awarded
           ) order by answer.salsicce_awarded desc, answer.user_id) as answers
    from public.birrevision_answers answer
    left join public.profiles profile on profile.id = answer.user_id
    join public.birrevision_rounds round on round.id = answer.round_id
    where answer.game_id = p_game_id and round.status = 'revealed'
    group by answer.round_id
  ) grouped;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', event.kind,
    'roundId', event.round_id,
    'payload', event.payload,
    'createdAt', event.created_at
  ) order by event.created_at desc), '[]'::jsonb)
  into v_events
  from (
    select * from public.birrevision_events event
    where event.game_id = p_game_id order by event.created_at desc limit 30
  ) event;

  select jsonb_build_object(
    'eligibleSalsicce', reward.eligible_salsicce,
    'conversionRate', reward.conversion_rate,
    'birreAwarded', reward.birre_awarded,
    'salsicceRemainder', reward.salsicce_remainder
  ) into v_my_reward
  from public.birrevision_rewards reward
  where reward.game_id = p_game_id and reward.user_id = v_user;

  return jsonb_build_object(
    'id', v_game.game_id,
    'code', v_game.room_code,
    'title', v_game.title,
    'phase', v_game.phase,
    'hostId', v_game.host_id,
    'hostName', v_host_name,
    'isHost', v_game.host_id = v_user,
    'categories', v_game.categories,
    'roundsTotal', v_game.rounds_total,
    'minPlayers', v_game.min_players,
    'heartbeatTimeoutSeconds', v_game.heartbeat_timeout_seconds,
    'answerSeconds', v_game.answer_seconds,
    'leadSeconds', v_game.lead_seconds,
    'conversionRate', v_game.conversion_rate,
    'rules', v_game.rules,
    'currentRoundId', v_game.current_round_id,
    'eventVersion', v_game.event_version,
    'startedAt', v_game.started_at,
    'finishedAt', v_game.finished_at,
    'pausedAt', v_game.paused_at,
    'serverNow', now(),
    'players', v_players,
    'rounds', v_rounds,
    'reveals', v_reveals,
    'myAnswers', v_my_answers,
    'visibleAnswers', v_visible_answers,
    'events', v_events,
    'result', v_game.result,
    'myReward', v_my_reward
  );
end;
$$;

revoke all on function public.birrevision_get_state(uuid) from public;
grant execute on function public.birrevision_get_state(uuid) to authenticated;
