-- Keep wager rows after a refund so members can still see their own bet and
-- net result in the game history. Refunds remain single-shot: every caller
-- (cancel, void, outcome, expiry sweep) is guarded by the game status.

create or replace function private.refund_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.special_games%rowtype;
  v_bet record;
begin
  select game.*
  into v_game
  from public.special_games game
  where id = p_game_id
  for update;

  if not found then
    return;
  end if;

  if v_game.kind = 'bet' then
    for v_bet in
      select bet.user_id, bet.stake
      from public.game_bets bet
      where bet.game_id = p_game_id
    loop
      perform private.game_move(
        p_game_id, v_bet.user_id, v_bet.stake, 'bet_refund', 'bet_refund'
      );
    end loop;
  elsif v_game.kind = 'impostor'
        and exists (
          select 1 from public.game_participants participant
          where participant.game_id = p_game_id
            and participant.user_id = v_game.creator_id
        ) then
    perform private.game_move(
      p_game_id, v_game.creator_id, v_game.prize,
      'impostor_refund'::public.point_reason,
      'prize_refund'
    );
  end if;
end;
$$;

-- Resolved bets also keep their wager rows: game status prevents re-betting,
-- and the history needs the member's own option and stake.

create or replace function public.record_bet_outcome(
  p_game_id uuid,
  p_option integer,
  p_refund boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_total integer;
  v_winning integer;
  v_bet record;
  v_payout integer;
  v_sum integer := 0;
  v_first_user uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_refund is null then
    raise exception 'An outcome decision is required' using errcode = '22023';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.creator_id <> v_user then
    raise exception 'Only the creator can record the outcome' using errcode = '42501';
  end if;

  if v_game.status <> 'closed' then
    raise exception 'The bet is not awaiting an outcome' using errcode = '55000';
  end if;

  if p_refund then
    perform private.refund_game(p_game_id);

    update public.special_games
    set status = 'finished', refunded = true, resolved_at = now()
    where id = p_game_id;
    return;
  end if;

  if p_option is null or p_option < 0 or p_option >= array_length(v_game.options, 1) then
    raise exception 'Invalid outcome option' using errcode = '22023';
  end if;

  select coalesce(sum(bet.stake), 0)::integer
  into v_total
  from public.game_bets bet
  where bet.game_id = p_game_id;

  select coalesce(sum(bet.stake), 0)::integer
  into v_winning
  from public.game_bets bet
  where bet.game_id = p_game_id and bet.option_index = p_option;

  if v_total = 0 or v_winning = 0 then
    perform private.refund_game(p_game_id);

    update public.special_games
    set status = 'finished', refunded = true, resolved_at = now()
    where id = p_game_id;
    return;
  end if;

  for v_bet in
    select bet.user_id, bet.stake
    from public.game_bets bet
    where bet.game_id = p_game_id and bet.option_index = p_option
    order by bet.user_id
  loop
    v_payout := floor(v_bet.stake::numeric * v_total / v_winning)::integer;

    if v_first_user is null then
      v_first_user := v_bet.user_id;
    end if;

    perform private.game_move(
      p_game_id, v_bet.user_id, v_payout, 'bet_payout', 'bet_payout'
    );

    v_sum := v_sum + v_payout;
  end loop;

  if v_total > v_sum then
    perform private.game_move(
      p_game_id, v_first_user, v_total - v_sum,
      'bet_payout', 'bet_payout_remainder'
    );
  end if;

  update public.special_games
  set status = 'finished', winning_option = p_option, resolved_at = now()
  where id = p_game_id;
end;
$$;
