-- Birrevision — deterministic host election, pause/resume recovery, winner
-- detection, winner-only Salsicce → Birre conversion and fallback sweep.
-- Host changes never touch round timestamps, answers or scoring.

-- Elect a host under the game lock with a compare-and-swap on the old host.
-- A stale claim simply leaves the server's host unchanged.
create or replace function private.birrevision_elect_host(
  p_game_id uuid,
  p_expected_host uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_new_host uuid;
  v_connected integer;
  v_round_id uuid;
begin
  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase in ('finished', 'cancelled', 'voided') then
    return;
  end if;

  if p_expected_host is not null and p_expected_host <> v_game.host_id then
    return;
  end if;

  select count(*) into v_connected
  from public.birrevision_players player
  where player.game_id = p_game_id
    and player.last_seen_at is not null
    and player.last_seen_at >
        now() - make_interval(secs => v_game.heartbeat_timeout_seconds);

  if v_connected > 0 then
    if exists (
      select 1 from public.birrevision_players player
      where player.game_id = p_game_id and player.user_id = v_game.host_id
        and player.last_seen_at is not null
        and player.last_seen_at >
            now() - make_interval(secs => v_game.heartbeat_timeout_seconds)
    ) then
      return;
    end if;

    select player.user_id into v_new_host
    from public.birrevision_players player
    left join public.game_participants participant
      on participant.game_id = p_game_id and participant.user_id = player.user_id
    where player.game_id = p_game_id
      and player.last_seen_at is not null
      and player.last_seen_at >
          now() - make_interval(secs => v_game.heartbeat_timeout_seconds)
    order by player.last_seen_at desc, participant.joined_at asc, player.user_id asc
    limit 1;

    if v_new_host is null then
      return;
    end if;

    update public.birrevision_games
    set host_id = v_new_host
    where game_id = p_game_id and host_id = v_game.host_id;
    if not found then
      return;
    end if;

    perform private.birrevision_log(p_game_id, 'host_changed', null,
      jsonb_build_object('from', v_game.host_id, 'to', v_new_host));
    return;
  end if;

  -- Nobody is connected: terminate an open lobby, pause a live match after
  -- voiding the current round so no Salsicce are awarded for unheard audio.
  if v_game.phase = 'lobby' then
    update public.birrevision_games set phase = 'cancelled' where game_id = p_game_id;
    update public.special_games set status = 'cancelled' where id = p_game_id;
    perform private.birrevision_log(p_game_id, 'game_cancelled', null, '{}'::jsonb);
  elsif v_game.phase = 'playing' and v_game.current_round_id is not null then
    v_round_id := v_game.current_round_id;
    insert into public.birrevision_round_events (round_id, kind)
    values (v_round_id, 'void')
    on conflict (round_id, kind) do nothing;
    if found then
      update public.birrevision_rounds set status = 'voided' where id = v_round_id;
      delete from public.birrevision_answers where round_id = v_round_id;
      update public.birrevision_games
      set phase = 'paused', paused_at = now(), voided_round_id = v_round_id
      where game_id = p_game_id;
      perform private.birrevision_log(p_game_id, 'game_paused', v_round_id,
        jsonb_build_object('reason', 'no_players_connected'));
    end if;
  end if;
end;
$$;

revoke all on function private.birrevision_elect_host(uuid, uuid) from public;
grant execute on function private.birrevision_elect_host(uuid, uuid) to service_role;

-- Resume a paused room: elect is done by the caller. The voided round is
-- reused with a fresh song so the configured round count is preserved.
create or replace function private.birrevision_resume(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_songs uuid[];
  v_song_id uuid;
begin
  v_game := private.birrevision_lock(p_game_id);
  if v_game.phase <> 'paused' then
    return;
  end if;
  if not exists (
    select 1 from public.birrevision_players player
    where player.game_id = p_game_id
      and player.last_seen_at is not null
      and player.last_seen_at >
          now() - make_interval(secs => v_game.heartbeat_timeout_seconds)
  ) then
    return;
  end if;

  if v_game.voided_round_id is not null then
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
    select song.id into v_song_id
    from unnest(v_songs) as song(id)
    order by encode(extensions.gen_random_bytes(8), 'hex')
    limit 1;

    delete from public.birrevision_answers where round_id = v_game.voided_round_id;
    update public.birrevision_rounds
    set status = 'upcoming', song_id = v_song_id,
        start_at = null, reveal_at = null,
        clip_offset_seconds = null, clip_duration_seconds = null
    where id = v_game.voided_round_id;
  end if;

  update public.birrevision_games
  set phase = 'playing', paused_at = null, voided_round_id = null, current_round_id = null
  where game_id = p_game_id;
  perform private.birrevision_log(p_game_id, 'game_resumed', null, '{}'::jsonb);

  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  perform private.birrevision_schedule_next(v_game);
end;
$$;

revoke all on function private.birrevision_resume(uuid) from public;
grant execute on function private.birrevision_resume(uuid) to service_role;

-- Winner(s): every player tied at the highest Salsicce total wins.
create or replace function private.birrevision_finish(p_game public.birrevision_games)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_winners uuid[];
  v_standings jsonb;
  v_now timestamptz := now();
begin
  if p_game.phase not in ('playing', 'paused')
     or (select status from public.special_games where id = p_game.game_id) <> 'active' then
    return;
  end if;

  select max(player.salsicce) into v_max
  from public.birrevision_players player where player.game_id = p_game.game_id;
  if v_max is null then
    v_max := 0;
  end if;

  select array(
    select player.user_id
    from public.birrevision_players player
    where player.game_id = p_game.game_id and player.salsicce = v_max
  ) into v_winners;

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', ranked.user_id,
    'displayName', coalesce(profile.display_name, 'Giocatore'),
    'salsicce', ranked.salsicce,
    'answeredCount', ranked.answered_count,
    'position', ranked.position,
    'isWinner', ranked.salsicce = v_max
  ) order by ranked.position, ranked.user_id), '[]'::jsonb)
  into v_standings
  from (
    select player.user_id, player.salsicce, player.answered_count,
           dense_rank() over (order by player.salsicce desc) as position
    from public.birrevision_players player
    where player.game_id = p_game.game_id
  ) ranked
  left join public.profiles profile on profile.id = ranked.user_id;

  update public.birrevision_games
  set phase = 'finished', finished_at = v_now, current_round_id = null,
      paused_at = null, winner_ids = v_winners,
      result = jsonb_build_object(
        'standings', v_standings,
        'winners', to_jsonb(v_winners),
        'conversionRate', p_game.conversion_rate,
        'roundsTotal', p_game.rounds_total
      )
  where game_id = p_game.game_id;
  update public.special_games set status = 'finished' where id = p_game.game_id;

  perform private.birrevision_log(p_game.game_id, 'game_finished', null,
    jsonb_build_object('winners', to_jsonb(v_winners), 'salsicceMax', v_max));

  perform private.birrevision_award_rewards(p_game.game_id);
end;
$$;

revoke all on function private.birrevision_finish(public.birrevision_games) from public;
grant execute on function private.birrevision_finish(public.birrevision_games) to service_role;

-- Winner-only conversion through the append-only ledger. The daily cap is the
-- existing per-reason Birre Up! pattern: sum today's ledger rows, then clamp.
create or replace function private.birrevision_award_rewards(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_player record;
  v_salsicce integer;
  v_birre integer;
  v_used integer;
  v_awarded integer;
  v_source_id uuid;
begin
  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  if v_game.phase <> 'finished'
     or (select status from public.special_games where id = p_game_id) <> 'finished' then
    return;
  end if;

  for v_player in
    select user_id from unnest(coalesce(v_game.winner_ids, '{}'::uuid[])) as user_id
  loop
    select player.salsicce into v_salsicce
    from public.birrevision_players player
    where player.game_id = p_game_id and player.user_id = v_player.user_id;
    v_salsicce := greatest(coalesce(v_salsicce, 0), 0);
    v_birre := v_salsicce / v_game.conversion_rate;

    select coalesce(sum(transaction.amount), 0)::integer into v_used
    from public.point_transactions transaction
    where transaction.user_id = v_player.user_id
      and transaction.reason = 'birrevision_conversion'
      and private.zurich_date(transaction.created_at) = private.current_zurich_date();

    v_awarded := least(v_birre, greatest(100 - v_used, 0));

    insert into public.birrevision_rewards (
      game_id, user_id, eligible_salsicce, conversion_rate,
      birre_awarded, salsicce_remainder
    ) values (
      p_game_id, v_player.user_id, v_salsicce, v_game.conversion_rate,
      v_awarded, v_salsicce % v_game.conversion_rate
    )
    on conflict (game_id, user_id) do nothing
    returning source_id into v_source_id;

    if v_source_id is not null and v_awarded > 0 then
      perform private.record_point(
        v_player.user_id,
        v_awarded,
        'birrevision_conversion',
        v_source_id,
        format('Birrevision · %s 🌭 ÷ %s = %s 🍺', v_salsicce, v_game.conversion_rate, v_awarded),
        null,
        null
      );
    end if;
  end loop;

  perform private.birrevision_log(p_game_id, 'rewards_awarded', null,
    jsonb_build_object('conversionRate', v_game.conversion_rate));
end;
$$;

revoke all on function private.birrevision_award_rewards(uuid) from public;
grant execute on function private.birrevision_award_rewards(uuid) to service_role;

create or replace function public.birrevision_leaderboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', totals.user_id,
    'displayName', coalesce(profile.display_name, 'Giocatore'),
    'salsicce', totals.salsicce,
    'games', totals.games,
    'birre', coalesce(rewarded.birre, 0),
    'position', totals.position
  ) order by totals.position, totals.user_id), '[]'::jsonb)
  from (
    select player.user_id,
           sum(player.salsicce)::integer as salsicce,
           count(distinct player.game_id)::integer as games,
           dense_rank() over (order by sum(player.salsicce) desc) as position
    from public.birrevision_players player
    join public.birrevision_games game on game.game_id = player.game_id
    where game.phase = 'finished'
    group by player.user_id
  ) totals
  left join public.profiles profile on profile.id = totals.user_id
  left join (
    select reward.user_id, sum(reward.birre_awarded)::integer as birre
    from public.birrevision_rewards reward
    group by reward.user_id
  ) rewarded on rewarded.user_id = totals.user_id
  where (select private.is_active_member());
$$;

revoke all on function public.birrevision_leaderboard() from public;
grant execute on function public.birrevision_leaderboard() to authenticated;

-- Fallback reconciliation only. Normal play advances at the stored deadline
-- through birrevision_advance_if_due()/birrevision_sync() long before cron.
create or replace function private.birrevision_sweep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
begin
  for v_game in
    select game.* from public.birrevision_games game
    where game.phase in ('playing', 'paused')
  loop
    perform private.birrevision_advance_due(v_game.game_id);
    perform private.birrevision_elect_host(v_game.game_id, null);

    select game.* into v_game
    from public.birrevision_games game where game.game_id = v_game.game_id;
    if v_game.phase = 'paused' and exists (
      select 1 from public.birrevision_players player
      where player.game_id = v_game.game_id
        and player.last_seen_at is not null
        and player.last_seen_at >
            now() - make_interval(secs => v_game.heartbeat_timeout_seconds)
    ) then
      perform private.birrevision_resume(v_game.game_id);
    end if;
  end loop;

  -- Reward retries: a finished game may have been settled before all winners
  -- were known, or a ledger write may have failed mid-transaction.
  for v_game in
    select game.* from public.birrevision_games game where game.phase = 'finished'
  loop
    perform private.birrevision_award_rewards(v_game.game_id);
  end loop;
end;
$$;

revoke all on function private.birrevision_sweep() from public;
grant execute on function private.birrevision_sweep() to service_role;

create or replace function public.run_due_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_month date;
  v_intesa_game uuid;
begin
  perform private.ensure_season(private.current_season_month());
  perform private.ensure_team_week(now());
  perform private.notify_due_daily_activity();

  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  perform private.sweep_expired_confessions();

  for v_intesa_game in
    select state.game_id
    from public.game_intesa_state state
    join public.special_games game on game.id = state.game_id
    where game.status = 'active'
      and not state.finished
      and exists (
        select 1 from public.game_intesa_rounds round
        where round.game_id = state.game_id
          and round.round_no = state.current_round
          and round.resolved_at is null
          and round.ends_at <= now()
      )
  loop
    perform private.advance_intesa_round(v_intesa_game, 'timeout');
  end loop;

  perform private.close_due_daily_activities();

  -- Birropoly timeouts, reconnection handover and conversion retries.
  perform private.birropoly_sweep();

  -- Birrevision round deadlines, host failover and reward retries. Fallback
  -- only: clients advance due rounds at the deadline through RPCs.
  perform private.birrevision_sweep();

  for v_week_id in
    select week.id
    from public.team_weeks week
    where week.status = 'open'
      and week.ends_at <= now()
    order by week.starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;

  for v_month in
    select season.month_start
    from public.seasons season
    where season.status = 'active'
      and season.month_end < private.current_zurich_date()
    order by season.month_start
  loop
    perform private.close_season(v_month, now());
  end loop;

  -- Monday 12:00 Zurich, inside the guard in ensure_cronache_draft.
  perform private.ensure_cronache_draft(now());
end;
$$;
