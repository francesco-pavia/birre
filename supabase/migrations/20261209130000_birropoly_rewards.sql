-- Birropoly — finish detection, Salsicce → Birre conversion and maintenance.
-- Conversion uses the rate snapshotted on the game row, awards through the
-- existing append-only Birre ledger and is idempotent by game + player.

create or replace function private.birropoly_award_rewards(
  p_game public.birropoly_games
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player record;
  v_team_balance bigint;
  v_members integer;
  v_base integer;
  v_remainder integer;
  v_seat integer;
  v_eligible integer;
  v_birre integer;
  v_leftover integer;
  v_reward_id uuid;
begin
  if p_game.phase <> 'finished' or (select status from public.special_games where id = p_game.game_id) <> 'finished' then
    return;
  end if;

  for v_player in
    select player.*,
           row_number() over (partition by player.team order by player.turn_order) as team_seat
    from public.birropoly_players player
    where player.game_id = p_game.game_id
      and not player.bankrupt
    order by player.turn_order
  loop
    v_eligible := greatest(v_player.balance, 0)::integer;

    if p_game.mode = 'teams' and v_player.team is not null then
      select team.balance, count(member.user_id)
      into v_team_balance, v_members
      from public.birropoly_teams team
      join public.birropoly_players member
        on member.game_id = team.game_id and member.team = team.team
       and not member.bankrupt
      where team.game_id = p_game.game_id and team.team = v_player.team
      group by team.balance;

      v_base := (v_team_balance / nullif(v_members, 0))::integer;
      v_remainder := (v_team_balance % nullif(v_members, 0))::integer;
      v_seat := coalesce(v_player.team_seat, 1) - 1;
      v_eligible := v_base + case when v_seat < v_remainder then 1 else 0 end;
    end if;

    v_birre := v_eligible / p_game.conversion_rate;
    v_leftover := v_eligible % p_game.conversion_rate;

    insert into public.birropoly_rewards (
      game_id, user_id, eligible_salsicce, conversion_rate,
      birre_awarded, salsicce_remainder
    )
    values (
      p_game.game_id, v_player.user_id, v_eligible, p_game.conversion_rate,
      v_birre, v_leftover
    )
    on conflict (game_id, user_id) do nothing
    returning source_id into v_reward_id;

    if v_reward_id is not null then
      perform private.record_point(
        v_player.user_id,
        v_birre,
        'birropoly_conversion',
        v_reward_id,
        format('Birropoly · %s 🌭 ÷ %s = %s 🍺', v_eligible, p_game.conversion_rate, v_birre),
        null,
        null
      );
    end if;
  end loop;

  perform private.birropoly_log(p_game.game_id, null, 'rewards_awarded', jsonb_build_object(
    'conversionRate', p_game.conversion_rate
  ));
end;
$$;

revoke all on function private.birropoly_award_rewards(public.birropoly_games) from public;
grant execute on function private.birropoly_award_rewards(public.birropoly_games) to service_role;

create or replace function public.birropoly_finish_if_won(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
  v_alive integer;
  v_winner uuid;
  v_winner_team public.team_name;
  v_standings jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(p_game_id::text));
  select game.* into v_game from public.birropoly_games game where game.game_id = p_game_id;
  if v_game.game_id is null or v_game.phase in ('finished', 'cancelled') then
    return;
  end if;
  if (select status from public.special_games where id = p_game_id) <> 'active' then
    return;
  end if;

  select count(*) into v_alive
  from public.birropoly_players player
  where player.game_id = p_game_id and not player.bankrupt;
  if v_alive > 1 then
    return;
  end if;

  if v_alive = 1 then
    select player.user_id, player.team into v_winner, v_winner_team
    from public.birropoly_players player
    where player.game_id = p_game_id and not player.bankrupt
    order by player.turn_order
    limit 1;
  end if;

  select jsonb_agg(jsonb_build_object(
    'userId', ranked.user_id,
    'displayName', ranked.display_name,
    'team', ranked.team,
    'balance', ranked.balance,
    'positionOnBoard', ranked.position_on_board,
    'properties', ranked.properties,
    'tavoli', ranked.tavoli,
    'birrifici', ranked.birrifici,
    'rentCollected', ranked.rent_collected,
    'rentPaid', ranked.rent_paid,
    'wealth', ranked.wealth,
    'bankrupt', ranked.bankrupt
  ) order by ranked.rank_no)
  into v_standings
  from (
    select player.user_id,
           coalesce(profile.display_name, 'Membro') as display_name,
           player.team,
           player.balance,
           player.position as position_on_board,
           (select count(*) from public.birropoly_properties property
             where property.game_id = p_game_id
               and (property.owner_user_id = player.user_id
                    or (player.team is not null and property.owner_team = player.team))) as properties,
           (select coalesce(sum(property.tavoli), 0) from public.birropoly_properties property
             where property.game_id = p_game_id
               and (property.owner_user_id = player.user_id
                    or (player.team is not null and property.owner_team = player.team))) as tavoli,
           (select count(*) from public.birropoly_properties property
             where property.game_id = p_game_id and property.birrificio
               and (property.owner_user_id = player.user_id
                    or (player.team is not null and property.owner_team = player.team))) as birrifici,
           player.rent_collected,
           player.rent_paid,
           player.balance::bigint + coalesce((
             select sum(space.price / 2)
             from public.birropoly_properties property
             join public.birropoly_spaces space on space.space_index = property.space_index
             where property.game_id = p_game_id
               and (property.owner_user_id = player.user_id
                    or (player.team is not null and property.owner_team = player.team))
           ), 0)::bigint as wealth,
           player.bankrupt,
           row_number() over (
             order by player.bankrupt,
                      (player.balance::bigint + coalesce((
                        select sum(space.price / 2)
                        from public.birropoly_properties property
                        join public.birropoly_spaces space on space.space_index = property.space_index
                        where property.game_id = p_game_id
                          and (property.owner_user_id = player.user_id
                               or (player.team is not null and property.owner_team = player.team))
                      ), 0)) desc,
                      player.turn_order
           ) as rank_no
    from public.birropoly_players player
    left join public.profiles profile on profile.id = player.user_id
    where player.game_id = p_game_id
  ) ranked;

  update public.birropoly_games
  set phase = 'finished',
      finished_at = now(),
      winner_user_id = v_winner,
      winner_team = v_winner_team,
      result = jsonb_build_object(
        'standings', coalesce(v_standings, '[]'::jsonb),
        'conversionRate', v_game.conversion_rate,
        'mode', v_game.mode
      ),
      phase_started_at = now()
  where game_id = p_game_id;

  update public.special_games set status = 'finished' where id = p_game_id;

  perform private.birropoly_log(p_game_id, null, 'game_finished', jsonb_build_object(
    'winner', v_winner, 'winnerTeam', v_winner_team, 'standings', coalesce(v_standings, '[]'::jsonb)
  ));

  v_game.phase := 'finished';
  perform private.birropoly_award_rewards(v_game);
end;
$$;

revoke all on function public.birropoly_finish_if_won(uuid) from public;
grant execute on function public.birropoly_finish_if_won(uuid) to service_role;

create or replace function public.birropoly_conclude(
  p_game_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'conclude');
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può terminare la partita' using errcode = '42501';
  end if;
  if v_game.phase in ('finished', 'cancelled', 'lobby') then
    raise exception 'Partita già terminata' using errcode = '55000';
  end if;

  update public.birropoly_games
  set phase = 'paused', paused_at = now()
  where game_id = p_game_id;
  perform public.birropoly_finish_if_won(p_game_id);
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_conclude(uuid, text) from public;
grant execute on function public.birropoly_conclude(uuid, text) to authenticated;

-- Timeout, reconnection and reward sweep. Called by run_due_maintenance every
-- 30 seconds with database-owner privileges.
create or replace function private.birropoly_sweep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
  v_new_host uuid;
  v_last_seen timestamptz;
begin
  for v_game in
    select game.* from public.birropoly_games game
    where game.phase not in ('finished', 'cancelled')
  loop
    -- Team votes: default outcome is "no", which starts an auction.
    if v_game.phase = 'awaiting_team_vote'
       and coalesce(v_game.vote_started_at, v_game.phase_started_at) + (v_game.vote_seconds || ' seconds')::interval <= now()
    then
      perform private.birropoly_apply_team_buy(v_game.game_id, false);
      continue;
    end if;

    -- Auctions close at their stored deadline.
    if v_game.phase = 'auction' and exists (
      select 1 from public.birropoly_auctions auction
      where auction.game_id = v_game.game_id and auction.status = 'open'
        and auction.ends_at <= now()
    ) then
      perform private.birropoly_close_auction(v_game.game_id);
      continue;
    end if;

    -- A card left unresolved past the turn timer resolves automatically.
    if v_game.phase = 'resolving_card'
       and v_game.phase_started_at + (v_game.turn_seconds || ' seconds')::interval <= now()
    then
      perform private.birropoly_apply_card(
        v_game, v_game.turn_user_id, v_game.pending_card_id
      );
      perform private.birropoly_end_turn(v_game.game_id, v_game.pending_keep_turn);
      continue;
    end if;

    -- Host transfer after the 2-minute reconnection grace period.
    select presence.last_seen_at into v_last_seen
    from public.birropoly_presence presence
    where presence.game_id = v_game.game_id and presence.user_id = v_game.host_id;

    if v_last_seen is not null and v_last_seen < now() - interval '2 minutes' then
      select player.user_id into v_new_host
      from public.birropoly_players player
      left join public.birropoly_presence presence
        on presence.game_id = player.game_id and presence.user_id = player.user_id
      where player.game_id = v_game.game_id
        and not player.bankrupt
        and player.user_id <> v_game.host_id
        and coalesce(presence.last_seen_at > now() - interval '2 minutes', false)
      order by player.turn_order
      limit 1;

      if v_new_host is not null then
        update public.birropoly_games set host_id = v_new_host where game_id = v_game.game_id;
        perform private.birropoly_log(v_game.game_id, null, 'host_transferred', jsonb_build_object(
          'host', v_new_host, 'reason', 'disconnect'
        ));
      end if;
    end if;
  end loop;

  for v_game in
    select game.* from public.birropoly_games game
    where game.phase = 'finished'
      and (select status from public.special_games where id = game.game_id) = 'finished'
      and not exists (
        select 1 from public.birropoly_rewards reward where reward.game_id = game.game_id
      )
  loop
    perform private.birropoly_award_rewards(v_game);
  end loop;
end;
$$;

revoke all on function private.birropoly_sweep() from public;
grant execute on function private.birropoly_sweep() to service_role;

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
