-- Birropoly — game management fixes:
--   * resume restores the phase that was active before the pause
--   * the host can conclude early; the wealthiest solvent player/team wins
--   * cancelling or voiding a special game also closes its Birropoly state

alter table public.birropoly_games
  add column pre_pause_phase public.birropoly_phase;

create or replace function private.birropoly_player_wealth(
  p_game_id uuid,
  p_user uuid
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select player.balance::bigint + coalesce((
    select sum(space.price / 2)
    from public.birropoly_properties property
    join public.birropoly_spaces space on space.space_index = property.space_index
    where property.game_id = p_game_id
      and (property.owner_user_id = p_user
           or (player.team is not null and property.owner_team = player.team))
  ), 0)::bigint
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = p_user;
$$;

revoke all on function private.birropoly_player_wealth(uuid, uuid) from public;
grant execute on function private.birropoly_player_wealth(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Pause / resume preserves the pending phase
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_pause(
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
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'pause');
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può mettere in pausa' using errcode = '42501';
  end if;
  if v_game.phase not in ('active', 'awaiting_purchase', 'auction', 'awaiting_team_vote', 'resolving_card') then
    raise exception 'Partita non pausabile' using errcode = '55000';
  end if;

  update public.birropoly_games
  set phase = 'paused', paused_at = now(), pre_pause_phase = v_game.phase
  where game_id = p_game_id;
  perform private.birropoly_log(p_game_id, v_user, 'game_paused', jsonb_build_object(
    'previousPhase', v_game.phase
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_pause(uuid, text) from public;
grant execute on function public.birropoly_pause(uuid, text) to authenticated;

create or replace function public.birropoly_resume(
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
  v_phase public.birropoly_phase;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'resume');
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può riprendere la partita' using errcode = '42501';
  end if;
  if v_game.phase <> 'paused' then
    raise exception 'La partita non è in pausa' using errcode = '55000';
  end if;

  v_phase := coalesce(v_game.pre_pause_phase, 'active');
  update public.birropoly_games
  set phase = v_phase, paused_at = null, pre_pause_phase = null, phase_started_at = now()
  where game_id = p_game_id;
  perform private.birropoly_log(p_game_id, v_user, 'game_resumed', jsonb_build_object(
    'phase', v_phase
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_resume(uuid, text) from public;
grant execute on function public.birropoly_resume(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Finish, with optional early conclusion by wealth
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_finish_game(
  p_game_id uuid,
  p_force boolean default false
)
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

  if v_alive > 1 and not coalesce(p_force, false) then
    return;
  end if;

  if v_alive = 1 then
    select player.user_id, player.team into v_winner, v_winner_team
    from public.birropoly_players player
    where player.game_id = p_game_id and not player.bankrupt
    order by player.turn_order
    limit 1;
  elsif coalesce(p_force, false) then
    -- Early conclusion: only the wealthiest solvent player wins. Ties use turn
    -- order, which is deterministic and already used for standings.
    select player.user_id, player.team into v_winner, v_winner_team
    from public.birropoly_players player
    where player.game_id = p_game_id and not player.bankrupt
    order by private.birropoly_player_wealth(p_game_id, player.user_id) desc, player.turn_order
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
           private.birropoly_player_wealth(p_game_id, player.user_id) as wealth,
           player.bankrupt,
           row_number() over (
             order by player.bankrupt,
                      private.birropoly_player_wealth(p_game_id, player.user_id) desc,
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
      phase_started_at = now(),
      paused_at = null,
      pre_pause_phase = null
  where game_id = p_game_id;

  update public.special_games set status = 'finished' where id = p_game_id;

  perform private.birropoly_log(p_game_id, null, 'game_finished', jsonb_build_object(
    'winner', v_winner, 'winnerTeam', v_winner_team, 'standings', coalesce(v_standings, '[]'::jsonb)
  ));

  v_game.phase := 'finished';
  perform private.birropoly_award_rewards(v_game);
end;
$$;

revoke all on function public.birropoly_finish_game(uuid, boolean) from public;
grant execute on function public.birropoly_finish_game(uuid, boolean) to authenticated;
grant execute on function public.birropoly_finish_game(uuid, boolean) to service_role;

create or replace function public.birropoly_finish_if_won(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.birropoly_finish_game(p_game_id, false);
end;
$$;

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

  perform public.birropoly_finish_game(p_game_id, true);
  return public.birropoly_get_state(p_game_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelling/voiding the shared game also closes the Birropoly state
-- ---------------------------------------------------------------------------

create or replace function private.birropoly_sync_game_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'birropoly'
     and new.status in ('cancelled', 'voided')
     and new.status is distinct from old.status
  then
    update public.birropoly_games
    set phase = 'cancelled', paused_at = null, pre_pause_phase = null
    where game_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.birropoly_sync_game_status() from public;

drop trigger if exists birropoly_special_games_status on public.special_games;
create trigger birropoly_special_games_status
  after update of status on public.special_games
  for each row execute function private.birropoly_sync_game_status();
