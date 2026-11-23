-- Birre Calde — creators may bet, and odds return integer option indexes
--
-- Product decision: the creator of a Bet can wager under the same rules as any
-- other participant. The old guard in place_bet() rejected them with 42501.
--
-- get_bet_odds() declared option_index as integer but `unnest(...) with
-- ordinality` yields bigint, so the function failed with 42804 at runtime.
-- The applied migration is immutable; both functions are re-created here.

create or replace function public.get_bet_odds(p_game_id uuid)
returns table(option_index integer, label text, bettors integer, stake integer, share numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select coalesce(sum(bet.stake), 0)::integer
  into v_total
  from public.game_bets bet
  where bet.game_id = p_game_id;

  return query
  select (opt.position - 1)::integer, opt.label,
         coalesce(counted.bettors, 0)::integer,
         coalesce(counted.stake, 0)::integer,
         case when v_total = 0 then 0
           else round(coalesce(counted.stake, 0)::numeric * 100 / v_total, 1)
         end
  from public.special_games game
  cross join unnest(game.options) with ordinality as opt(label, position)
  left join (
    select bet.option_index, count(*)::integer as bettors, sum(bet.stake)::integer as stake
    from public.game_bets bet
    where bet.game_id = p_game_id
    group by bet.option_index
  ) counted on counted.option_index = (opt.position - 1)::integer
  where game.id = p_game_id
  order by opt.position;
end;
$$;

revoke all on function public.get_bet_odds(uuid) from public;
grant execute on function public.get_bet_odds(uuid) to authenticated;

create or replace function public.place_bet(
  p_game_id uuid,
  p_option integer,
  p_stake integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_existing public.game_bets%rowtype;
  v_balance bigint;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.kind <> 'bet' or v_game.status <> 'active' or now() >= v_game.closes_at then
    raise exception 'Betting is closed' using errcode = '55000';
  end if;

  -- The creator may bet like any other participant, under the same balance
  -- check and one-active-wager rule.
  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) then
    raise exception 'Only invited participants can bet' using errcode = '42501';
  end if;

  if p_option is null or p_option < 0 or p_option >= array_length(v_game.options, 1) then
    raise exception 'Invalid bet option' using errcode = '22023';
  end if;

  if p_stake is null or p_stake <= 0 or p_stake > 100000 then
    raise exception 'Invalid stake' using errcode = '22023';
  end if;

  select bet.*
  into v_existing
  from public.game_bets bet
  where bet.game_id = p_game_id and bet.user_id = v_user;

  v_balance := private.game_balance(v_user) + coalesce(v_existing.stake, 0);

  if v_balance < p_stake then
    raise exception 'Not enough Birre for that stake' using errcode = '55000';
  end if;

  if v_existing.game_id is not null then
    perform private.game_move(
      p_game_id, v_user, v_existing.stake, 'bet_refund', 'bet_change_refund'
    );
  end if;

  perform private.game_move(
    p_game_id, v_user, -p_stake, 'bet_stake', 'bet_stake'
  );

  insert into public.game_bets (game_id, user_id, option_index, stake)
  values (p_game_id, v_user, p_option, p_stake)
  on conflict (game_id, user_id) do update
  set option_index = excluded.option_index,
      stake = excluded.stake,
      updated_at = now();
end;
$$;

revoke all on function public.place_bet(uuid, integer, integer) from public;
grant execute on function public.place_bet(uuid, integer, integer) to authenticated;

-- Enforce the documented minimum of two bettors besides the creator. The
-- creator may now wager, but their stake alone cannot satisfy the minimum.
create or replace function public.close_bet(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_bettors integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.creator_id <> v_user then
    raise exception 'Only the creator can close the bet' using errcode = '42501';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The bet is not open' using errcode = '55000';
  end if;

  if now() < v_game.closes_at then
    raise exception 'The bet has not reached its closing time' using errcode = '55000';
  end if;

  update public.special_games
  set status = 'closed', closed_at = now()
  where id = p_game_id;

  select count(distinct bet.user_id)::integer
  into v_bettors
  from public.game_bets bet
  where bet.game_id = p_game_id
    and bet.user_id <> v_game.creator_id;

  if v_bettors < 2 then
    perform private.refund_game(p_game_id);

    update public.special_games
    set status = 'finished', refunded = true, resolved_at = now()
    where id = p_game_id;
  end if;
end;
$$;

revoke all on function public.close_bet(uuid) from public;
grant execute on function public.close_bet(uuid) to authenticated;
