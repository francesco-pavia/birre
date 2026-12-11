-- Birropoly — only the winner converts Salsicce into Birre, and the converted
-- amount is the winner's final total wealth from the standings (liquid balance
-- + property mortgage values + Tavoli/Birrifici resale value). All other
-- players receive no conversion and no ledger row.

create or replace function private.birropoly_award_rewards(
  p_game public.birropoly_games
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_winner uuid;
  v_eligible integer;
  v_birre integer;
  v_leftover integer;
  v_reward_id uuid;
begin
  if p_game.phase <> 'finished'
     or (select status from public.special_games where id = p_game.game_id) <> 'finished'
  then
    return;
  end if;

  -- birropoly_finish_game passes the pre-update row, so read the persisted
  -- winner when the snapshot does not carry it yet.
  v_winner := coalesce(
    p_game.winner_user_id,
    (select winner_user_id from public.birropoly_games where game_id = p_game.game_id)
  );

  if v_winner is null then
    return;
  end if;

  if not exists (
    select 1
    from public.birropoly_players player
    where player.game_id = p_game.game_id
      and player.user_id = v_winner
      and not player.bankrupt
  ) then
    return;
  end if;

  v_eligible := greatest(
    private.birropoly_player_wealth(p_game.game_id, v_winner), 0
  )::integer;
  v_birre := v_eligible / p_game.conversion_rate;
  v_leftover := v_eligible % p_game.conversion_rate;

  insert into public.birropoly_rewards (
    game_id, user_id, eligible_salsicce, conversion_rate,
    birre_awarded, salsicce_remainder
  )
  values (
    p_game.game_id, v_winner, v_eligible, p_game.conversion_rate,
    v_birre, v_leftover
  )
  on conflict (game_id, user_id) do nothing
  returning source_id into v_reward_id;

  if v_reward_id is not null then
    perform private.record_point(
      v_winner,
      v_birre,
      'birropoly_conversion',
      v_reward_id,
      format('Birropoly · %s 🌭 ÷ %s = %s 🍺', v_eligible, p_game.conversion_rate, v_birre),
      null,
      null
    );
  end if;

  perform private.birropoly_log(p_game.game_id, null, 'rewards_awarded', jsonb_build_object(
    'conversionRate', p_game.conversion_rate,
    'winner', v_winner
  ));
end;
$$;

revoke all on function private.birropoly_award_rewards(public.birropoly_games) from public;
grant execute on function private.birropoly_award_rewards(public.birropoly_games) to service_role;
