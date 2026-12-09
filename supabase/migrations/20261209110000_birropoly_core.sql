-- Birropoly — core gameplay: dice, movement, purchase, auctions, rent, taxes,
-- cards and bankruptcy. Every action acquires the per-game advisory lock via
-- private.birropoly_begin_action and is therefore serialised with all others.

-- ---------------------------------------------------------------------------
-- Shared internal helpers
-- ---------------------------------------------------------------------------

create or replace function private.birropoly_owner(
  p_game_id uuid,
  p_space_index integer
)
returns table (
  owner_user_id uuid,
  owner_team public.team_name,
  mortgaged boolean,
  tavoli integer,
  birrificio boolean,
  group_id text,
  space_kind public.birropoly_space_kind,
  space_name text,
  rents jsonb,
  price integer,
  mortgage_value integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select property.owner_user_id,
         property.owner_team,
         property.mortgaged,
         property.tavoli,
         property.birrificio,
         space.group_id,
         space.kind,
         space.name_it,
         space.rents,
         space.price,
         space.mortgage_value
  from public.birropoly_spaces space
  join public.birropoly_properties property
    on property.game_id = p_game_id and property.space_index = space.space_index
  where space.space_index = p_space_index;
$$;

revoke all on function private.birropoly_owner(uuid, integer) from public;
grant execute on function private.birropoly_owner(uuid, integer) to service_role;

create or replace function private.birropoly_same_owner(
  p_game public.birropoly_games,
  p_owner_user uuid,
  p_owner_team public.team_name,
  p_user uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_owner_user is not null then p_owner_user = p_user
    when p_owner_team is not null then exists (
      select 1 from public.birropoly_players player
      where player.game_id = p_game.game_id
        and player.user_id = p_user and player.team = p_owner_team
    )
    else false
  end;
$$;

revoke all on function private.birropoly_same_owner(public.birropoly_games, uuid, public.team_name, uuid) from public;
grant execute on function private.birropoly_same_owner(public.birropoly_games, uuid, public.team_name, uuid) to service_role;

create or replace function private.birropoly_transfer(
  p_game public.birropoly_games,
  p_from uuid,
  p_to uuid,
  p_amount integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_amount <= 0 or p_from = p_to then
    return;
  end if;

  if private.birropoly_balance(p_game, p_from) < p_amount then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;

  perform private.birropoly_move(p_game, p_from, -p_amount, p_reason || '_paid');
  perform private.birropoly_move(p_game, p_to, p_amount, p_reason || '_received');

  if p_reason = 'rent' then
    update public.birropoly_players
    set rent_paid = rent_paid + p_amount
    where game_id = p_game.game_id and user_id = p_from;
    update public.birropoly_players
    set rent_collected = rent_collected + p_amount
    where game_id = p_game.game_id and user_id = p_to;
  end if;

  perform private.birropoly_log(p_game.game_id, p_from, 'transfer', jsonb_build_object(
    'reason', p_reason, 'amount', p_amount, 'from', p_from, 'to', p_to
  ));
end;
$$;

revoke all on function private.birropoly_transfer(public.birropoly_games, uuid, uuid, integer, text) from public;
grant execute on function private.birropoly_transfer(public.birropoly_games, uuid, uuid, integer, text) to service_role;

create or replace function private.birropoly_end_turn(p_game_id uuid, p_keep_turn boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
  v_next uuid;
begin
  select game.* into v_game from public.birropoly_games game where game.game_id = p_game_id;

  if p_keep_turn and v_game.turn_user_id is not null then
    update public.birropoly_games
    set phase = 'active', pending_space = null, pending_card_id = null,
        pending_vote_kind = null, pending_vote_payload = null,
        pending_keep_turn = false, phase_started_at = now(), vote_started_at = null
    where game_id = p_game_id;
    return;
  end if;

  select player.user_id into v_next
  from public.birropoly_players player
  where player.game_id = p_game_id and not player.bankrupt
    and player.turn_order > v_game.turn_index
  order by player.turn_order
  limit 1;

  if v_next is null then
    select player.user_id into v_next
    from public.birropoly_players player
    where player.game_id = p_game_id and not player.bankrupt
    order by player.turn_order
    limit 1;
  end if;

  update public.birropoly_games game
  set phase = 'active',
      turn_user_id = v_next,
      turn_index = coalesce((
        select player.turn_order from public.birropoly_players player
        where player.game_id = p_game_id and player.user_id = v_next
      ), 0),
      consecutive_doubles = 0,
      pending_space = null,
      pending_card_id = null,
      pending_vote_kind = null,
      pending_vote_payload = null,
      pending_keep_turn = false,
      phase_started_at = now(),
      vote_started_at = null
  where game_id = p_game_id;

  if v_next is null then
    perform public.birropoly_finish_if_won(p_game_id);
  end if;
end;
$$;

revoke all on function private.birropoly_end_turn(uuid, boolean) from public;
grant execute on function private.birropoly_end_turn(uuid, boolean) to service_role;

create or replace function private.birropoly_go_to_jail(
  p_game public.birropoly_games,
  p_user uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.birropoly_players
  set position = 10, jail_rolls = 0
  where game_id = p_game.game_id and user_id = p_user;

  perform private.birropoly_log(p_game.game_id, p_user, 'jail', jsonb_build_object(
    'reason', ' Centro di Disintossicazione'
  ));
end;
$$;

revoke all on function private.birropoly_go_to_jail(public.birropoly_games, uuid) from public;
grant execute on function private.birropoly_go_to_jail(public.birropoly_games, uuid) to service_role;

create or replace function private.birropoly_rent(
  p_game_id uuid,
  p_space_index integer,
  p_dice_sum integer
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner record;
  v_amount integer := 0;
  v_count integer;
  v_complete boolean;
  v_level integer;
begin
  select * into v_owner from private.birropoly_owner(p_game_id, p_space_index);
  if v_owner.owner_user_id is null and v_owner.owner_team is null then
    return 0;
  end if;
  if v_owner.mortgaged then
    return 0;
  end if;

  if v_owner.space_kind = 'property' then
    v_amount := coalesce((v_owner.rents->>0)::integer, 0);

    select not exists (
      select 1
      from public.birropoly_properties property
      join public.birropoly_spaces space on space.space_index = property.space_index
      where property.game_id = p_game_id
        and space.kind = 'property'
        and space.group_id = v_owner.group_id
        and (property.owner_user_id is distinct from v_owner.owner_user_id
             or property.owner_team is distinct from v_owner.owner_team
             or property.mortgaged)
    ) into v_complete;

    if v_complete then
      v_amount := coalesce((v_owner.rents->>1)::integer, v_amount);
    end if;
    if v_owner.birrificio then
      v_amount := coalesce((v_owner.rents->>6)::integer, v_amount);
    elsif v_owner.tavoli > 0 then
      v_amount := coalesce((v_owner.rents->>(1 + v_owner.tavoli))::integer, v_amount);
    end if;
  elsif v_owner.space_kind = 'birrificio' then
    select count(*) into v_count
    from public.birropoly_properties property
    join public.birropoly_spaces space on space.space_index = property.space_index
    where property.game_id = p_game_id
      and space.kind = 'birrificio'
      and not property.mortgaged
      and (property.owner_user_id is not distinct from v_owner.owner_user_id
           and property.owner_team is not distinct from v_owner.owner_team);
    v_amount := coalesce((v_owner.rents->>greatest(v_count - 1, 0))::integer, 50);
  elsif v_owner.space_kind = 'servizio' then
    select count(*) into v_count
    from public.birropoly_properties property
    join public.birropoly_spaces space on space.space_index = property.space_index
    where property.game_id = p_game_id
      and space.kind = 'servizio'
      and not property.mortgaged
      and (property.owner_user_id is not distinct from v_owner.owner_user_id
           and property.owner_team is not distinct from v_owner.owner_team);
    v_amount := coalesce((v_owner.rents->>greatest(v_count - 1, 0))::integer, 4) * p_dice_sum;
  end if;

  return v_amount;
end;
$$;

revoke all on function private.birropoly_rent(uuid, integer, integer) from public;
grant execute on function private.birropoly_rent(uuid, integer, integer) to service_role;

create or replace function private.birropoly_draw_card(
  p_game public.birropoly_games,
  p_deck text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_card_id text;
begin
  select card.card_id into v_card_id
  from public.birropoly_game_cards card
  where card.game_id = p_game.game_id and card.deck = p_deck and not card.drawn
  order by card.draw_order
  limit 1;

  if v_card_id is null then
    update public.birropoly_game_cards
    set drawn = false
    where game_id = p_game.game_id and deck = p_deck;

    select card.card_id into v_card_id
    from public.birropoly_game_cards card
    where card.game_id = p_game.game_id and card.deck = p_deck
    order by card.draw_order
    limit 1;
  end if;

  update public.birropoly_game_cards
  set drawn = true
  where game_id = p_game.game_id and deck = p_deck and card_id = v_card_id;

  return v_card_id;
end;
$$;

revoke all on function private.birropoly_draw_card(public.birropoly_games, text) from public;
grant execute on function private.birropoly_draw_card(public.birropoly_games, text) to service_role;

create or replace function private.birropoly_resolve_landing(
  p_game public.birropoly_games,
  p_user uuid,
  p_dice_sum integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space public.birropoly_spaces%rowtype;
  v_owner record;
  v_rent integer;
  v_card_id text;
  v_creditor uuid;
  v_keep boolean;
begin
  select space.* into v_space
  from public.birropoly_spaces space
  join public.birropoly_players player
    on player.game_id = p_game.game_id and player.user_id = p_user
  where space.space_index = player.position;

  v_keep := p_game.consecutive_doubles > 0;

  case v_space.kind
    when 'property', 'birrificio', 'servizio' then
      select * into v_owner from private.birropoly_owner(p_game.game_id, v_space.space_index);
      if v_owner.owner_user_id is null and v_owner.owner_team is null then
        update public.birropoly_games
        set phase = case when p_game.mode = 'teams' then 'awaiting_team_vote'::public.birropoly_phase
                         else 'awaiting_purchase'::public.birropoly_phase end,
            pending_space = v_space.space_index,
            pending_keep_turn = v_keep,
            pending_vote_kind = case when p_game.mode = 'teams' then 'buy'::public.birropoly_vote_kind else null end,
            pending_vote_round = p_game.pending_vote_round + 1,
            pending_vote_payload = jsonb_build_object('spaceIndex', v_space.space_index),
            vote_started_at = now(),
            phase_started_at = now()
        where game_id = p_game.game_id;
        perform private.birropoly_log(p_game.game_id, p_user, 'property_offered', jsonb_build_object(
          'spaceIndex', v_space.space_index, 'name', v_space.name_it, 'price', v_owner.price
        ));
        return;
      end if;

      if private.birropoly_same_owner(p_game, v_owner.owner_user_id, v_owner.owner_team, p_user) then
        perform private.birropoly_log(p_game.game_id, p_user, 'property_safe', jsonb_build_object('spaceIndex', v_space.space_index));
      else
        v_rent := private.birropoly_rent(p_game.game_id, v_space.space_index, p_dice_sum);
        if v_owner.owner_user_id is not null then
          v_creditor := v_owner.owner_user_id;
        else
          select player.user_id into v_creditor
          from public.birropoly_players player
          where player.game_id = p_game.game_id and player.team = v_owner.owner_team
          order by player.turn_order
          limit 1;
        end if;
        perform private.birropoly_transfer(p_game, p_user, v_creditor, v_rent, 'rent');
      end if;

    when 'tax' then
      perform private.birropoly_move(p_game, p_user, -v_space.tax_amount, 'tassa');
      perform private.birropoly_log(p_game.game_id, p_user, 'tax', jsonb_build_object('amount', v_space.tax_amount));

    when 'serata', 'cassa' then
      v_card_id := private.birropoly_draw_card(p_game, v_space.card_deck);
      update public.birropoly_games
      set phase = 'resolving_card',
          pending_card_id = v_card_id,
          pending_keep_turn = v_keep,
          phase_started_at = now()
      where game_id = p_game.game_id;
      perform private.birropoly_log(p_game.game_id, p_user, 'card_drawn', jsonb_build_object('cardId', v_card_id));
      return;

    when 'go_to_jail' then
      perform private.birropoly_go_to_jail(p_game, p_user);

    else
      null;
  end case;

  perform private.birropoly_end_turn(p_game.game_id, v_keep);
end;
$$;

revoke all on function private.birropoly_resolve_landing(public.birropoly_games, uuid, integer) from public;
grant execute on function private.birropoly_resolve_landing(public.birropoly_games, uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Public actions
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_roll(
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
  v_d1 integer;
  v_d2 integer;
  v_sum integer;
  v_doubles boolean;
  v_doubles_count integer;
  v_old_position integer;
  v_new_position integer;
  v_jail_rolls integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'roll');

  if v_game.phase <> 'active' then
    raise exception 'Non è il momento di lanciare i dadi' using errcode = '55000';
  end if;
  if v_game.turn_user_id <> v_user then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = v_user and player.bankrupt
  ) then
    raise exception 'Sei fallito' using errcode = '55000';
  end if;

  v_d1 := floor(random() * 6)::integer + 1;
  v_d2 := floor(random() * 6)::integer + 1;
  v_sum := v_d1 + v_d2;
  v_doubles := v_d1 = v_d2;

  select player.position, player.jail_rolls into v_old_position, v_jail_rolls
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;

  insert into public.birropoly_dice_rolls (game_id, user_id, die1, die2, consecutive_doubles, in_jail)
  values (p_game_id, v_user, v_d1, v_d2, case when v_doubles then v_game.consecutive_doubles + 1 else 0 end,
          v_jail_rolls > 0);

  perform private.birropoly_log(p_game_id, v_user, 'dice', jsonb_build_object(
    'die1', v_d1, 'die2', v_d2, 'doubles', v_doubles, 'inJail', v_jail_rolls > 0
  ));

  if v_jail_rolls > 0 then
    if v_doubles then
      update public.birropoly_players set jail_rolls = 0
      where game_id = p_game_id and user_id = v_user;
      perform private.birropoly_log(p_game_id, v_user, 'jail_released', jsonb_build_object('method', 'doubles'));
    else
      if v_jail_rolls >= 3 then
        perform private.birropoly_move(v_game, v_user, -50, 'cauzione');
        update public.birropoly_players set jail_rolls = 0
        where game_id = p_game_id and user_id = v_user;
        perform private.birropoly_log(p_game_id, v_user, 'jail_released', jsonb_build_object('method', 'fee'));
      else
        update public.birropoly_players set jail_rolls = v_jail_rolls + 1
        where game_id = p_game_id and user_id = v_user;
        perform private.birropoly_log(p_game_id, v_user, 'jail_roll_failed', jsonb_build_object('attempt', v_jail_rolls + 1));
        perform private.birropoly_end_turn(p_game_id, false);
        return public.birropoly_get_state(p_game_id);
      end if;
    end if;
  end if;

  v_new_position := (v_old_position + v_sum) % 40;
  update public.birropoly_players set position = v_new_position
  where game_id = p_game_id and user_id = v_user;

  if v_old_position + v_sum >= 40 then
    perform private.birropoly_move(v_game, v_user, 200, 'partenza');
    perform private.birropoly_log(p_game_id, v_user, 'pass_start', jsonb_build_object('amount', 200));
  end if;

  v_doubles_count := case when v_doubles then v_game.consecutive_doubles + 1 else 0 end;
  update public.birropoly_games set consecutive_doubles = v_doubles_count
  where game_id = p_game_id;
  v_game.consecutive_doubles := v_doubles_count;

  if v_doubles_count >= 3 then
    perform private.birropoly_go_to_jail(v_game, v_user);
    update public.birropoly_games set consecutive_doubles = 0 where game_id = p_game_id;
    perform private.birropoly_log(p_game_id, v_user, 'three_doubles', jsonb_build_object('dice', v_sum));
    perform private.birropoly_end_turn(p_game_id, false);
  else
    perform private.birropoly_resolve_landing(v_game, v_user, v_sum);
  end if;

  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_roll(uuid, text) from public;
grant execute on function public.birropoly_roll(uuid, text) to authenticated;

create or replace function public.birropoly_buy(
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
  v_space_index integer;
  v_price integer;
  v_owner_team public.team_name;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'buy');
  if v_game.phase <> 'awaiting_purchase' or v_game.turn_user_id <> v_user then
    raise exception 'Non puoi acquistare ora' using errcode = '55000';
  end if;

  v_space_index := v_game.pending_space;
  select space.price into v_price
  from public.birropoly_spaces space where space.space_index = v_space_index;
  if v_price is null then
    raise exception 'Immobile non acquistabile' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.birropoly_properties property
    where property.game_id = p_game_id and property.space_index = v_space_index
      and (property.owner_user_id is not null or property.owner_team is not null)
  ) then
    raise exception 'Immobile già venduto' using errcode = '55000';
  end if;
  if private.birropoly_balance(v_game, v_user) < v_price then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;

  select player.team into v_owner_team
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;

  perform private.birropoly_move(v_game, v_user, -v_price, 'acquisto');

  update public.birropoly_properties
  set owner_user_id = case when v_game.mode = 'individual' then v_user else null end,
      owner_team = case when v_game.mode = 'teams' then v_owner_team else null end
  where game_id = p_game_id and space_index = v_space_index
    and owner_user_id is null and owner_team is null;

  perform private.birropoly_log(p_game_id, v_user, 'property_bought', jsonb_build_object(
    'spaceIndex', v_space_index, 'price', v_price
  ));

  perform private.birropoly_end_turn(p_game_id, v_game.pending_keep_turn);
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_buy(uuid, text) from public;
grant execute on function public.birropoly_buy(uuid, text) to authenticated;

create or replace function public.birropoly_decline(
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
  v_auction_id uuid;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'decline');
  if v_game.phase <> 'awaiting_purchase' or v_game.turn_user_id <> v_user then
    raise exception 'Non puoi rifiutare ora' using errcode = '55000';
  end if;

  insert into public.birropoly_auctions (game_id, space_index, ends_at)
  values (p_game_id, v_game.pending_space, now() + (v_game.auction_seconds || ' seconds')::interval)
  returning id into v_auction_id;

  update public.birropoly_games
  set phase = 'auction', pending_vote_kind = null, pending_vote_payload = null
  where game_id = p_game_id;

  perform private.birropoly_log(p_game_id, v_user, 'auction_started', jsonb_build_object(
    'auctionId', v_auction_id, 'spaceIndex', v_game.pending_space
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_decline(uuid, text) from public;
grant execute on function public.birropoly_decline(uuid, text) to authenticated;

create or replace function public.birropoly_bid(
  p_game_id uuid,
  p_auction_id uuid,
  p_amount integer,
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
  v_auction public.birropoly_auctions%rowtype;
  v_team public.team_name;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'bid');
  if v_game.phase <> 'auction' then
    raise exception 'Non c’è un’asta aperta' using errcode = '55000';
  end if;
  if p_amount is null or p_amount < 1 then
    raise exception 'Offerta non valida' using errcode = '22023';
  end if;

  select auction.* into v_auction
  from public.birropoly_auctions auction
  where auction.id = p_auction_id and auction.game_id = p_game_id;
  if v_auction.id is null or v_auction.status <> 'open' or v_auction.ends_at <= now() then
    raise exception 'L’asta è chiusa' using errcode = '55000';
  end if;
  if p_amount <= v_auction.current_bid then
    raise exception 'Offerta troppo bassa' using errcode = '22023';
  end if;
  if private.birropoly_balance(v_game, v_user) < p_amount then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;

  select player.team into v_team
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;

  insert into public.birropoly_bids (auction_id, bidder_user_id, amount)
  values (p_auction_id, v_user, p_amount);

  update public.birropoly_auctions
  set current_bid = p_amount,
      leader_user_id = v_user,
      leader_team = v_team
  where id = p_auction_id;

  perform private.birropoly_log(p_game_id, v_user, 'bid', jsonb_build_object(
    'auctionId', p_auction_id, 'amount', p_amount
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_bid(uuid, uuid, integer, text) from public;
grant execute on function public.birropoly_bid(uuid, uuid, integer, text) to authenticated;

create or replace function private.birropoly_close_auction(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
  v_auction public.birropoly_auctions%rowtype;
  v_price integer;
begin
  select game.* into v_game from public.birropoly_games game where game.game_id = p_game_id;
  select auction.* into v_auction
  from public.birropoly_auctions auction
  where auction.game_id = p_game_id and auction.status = 'open'
  order by auction.created_at desc
  limit 1;
  if v_auction.id is null then
    return;
  end if;

  if v_auction.ends_at > now() then
    return;
  end if;

  update public.birropoly_auctions set status = 'closed', resolved_at = now()
  where id = v_auction.id;

  if v_auction.leader_user_id is not null and v_auction.current_bid > 0
     and private.birropoly_balance(v_game, v_auction.leader_user_id) >= v_auction.current_bid then
    perform private.birropoly_move(v_game, v_auction.leader_user_id, -v_auction.current_bid, 'asta');
    update public.birropoly_properties
    set owner_user_id = case when v_game.mode = 'individual' then v_auction.leader_user_id else null end,
        owner_team = case when v_game.mode = 'teams' then v_auction.leader_team else null end
    where game_id = p_game_id and space_index = v_auction.space_index;
    select space.price into v_price from public.birropoly_spaces space where space.space_index = v_auction.space_index;
    perform private.birropoly_log(p_game_id, v_auction.leader_user_id, 'auction_won', jsonb_build_object(
      'spaceIndex', v_auction.space_index, 'amount', v_auction.current_bid, 'price', v_price
    ));
  else
    perform private.birropoly_log(p_game_id, null, 'auction_unsold', jsonb_build_object(
      'spaceIndex', v_auction.space_index
    ));
  end if;

  perform private.birropoly_end_turn(p_game_id, v_game.pending_keep_turn);
end;
$$;

revoke all on function private.birropoly_close_auction(uuid) from public;
grant execute on function private.birropoly_close_auction(uuid) to service_role;

create or replace function public.birropoly_close_auction(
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
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'close_auction');
  if v_game.phase <> 'auction' then
    raise exception 'Non c’è un’asta da chiudere' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.birropoly_auctions auction
    where auction.game_id = p_game_id and auction.status = 'open'
      and auction.ends_at > now()
  ) then
    perform private.birropoly_close_auction(p_game_id);
  else
    raise exception 'L’asta è ancora aperta' using errcode = '55000';
  end if;
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_close_auction(uuid, text) from public;
grant execute on function public.birropoly_close_auction(uuid, text) to authenticated;

create or replace function public.birropoly_resolve_card(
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
  v_card public.birropoly_cards%rowtype;
  v_effect jsonb;
  v_amount integer;
  v_other record;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'resolve_card');
  if v_game.phase <> 'resolving_card' or v_game.turn_user_id <> v_user then
    raise exception 'Non puoi risolvere la carta ora' using errcode = '55000';
  end if;

  select card.* into v_card from public.birropoly_cards card where card.id = v_game.pending_card_id;
  if v_card.id is null then
    raise exception 'Carta non trovata' using errcode = '22023';
  end if;
  v_effect := v_card.effect;
  v_amount := coalesce((v_effect->>'amount')::integer, 0);

  case v_effect->>'kind'
    when 'pay' then
      perform private.birropoly_move(v_game, v_user, -v_amount, 'carta');
    when 'receive' then
      perform private.birropoly_move(v_game, v_user, v_amount, 'carta');
    when 'pay_each', 'collect_each' then
      for v_other in
        select player.user_id
        from public.birropoly_players player
        where player.game_id = p_game_id
          and player.user_id <> v_user
          and not player.bankrupt
      loop
        if v_effect->>'kind' = 'pay_each' then
          perform private.birropoly_transfer(v_game, v_user, v_other.user_id, v_amount, 'carta');
        else
          perform private.birropoly_transfer(v_game, v_other.user_id, v_user, v_amount, 'carta');
        end if;
      end loop;
    when 'go_to_jail' then
      perform private.birropoly_go_to_jail(v_game, v_user);
    when 'go_to_start' then
      update public.birropoly_players set position = 0
      where game_id = p_game_id and user_id = v_user;
      perform private.birropoly_move(v_game, v_user, 200, 'partenza');
    when 'jail_card' then
      update public.birropoly_players set jail_cards = jail_cards + 1
      where game_id = p_game_id and user_id = v_user;
    else
      raise exception 'Effetto carta non riconosciuto' using errcode = '22023';
  end case;

  perform private.birropoly_log(p_game_id, v_user, 'card_resolved', jsonb_build_object(
    'cardId', v_card.id, 'deck', v_card.deck, 'text', v_card.text_it, 'effect', v_effect
  ));

  perform private.birropoly_end_turn(p_game_id, v_game.pending_keep_turn);
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_resolve_card(uuid, text) from public;
grant execute on function public.birropoly_resolve_card(uuid, text) to authenticated;

create or replace function public.birropoly_declare_bankruptcy(
  p_game_id uuid,
  p_idempotency_key text,
  p_creditor_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_team public.team_name;
  v_creditor_team public.team_name;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'bankruptcy');
  if v_game.phase in ('lobby', 'paused') then
    raise exception 'Non puoi fallire ora' using errcode = '55000';
  end if;

  select player.team into v_team
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;

  if p_creditor_user_id is not null then
    select player.team into v_creditor_team
    from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = p_creditor_user_id;
  end if;

  -- Transfer every asset to the creditor (or to the bank when there is none).
  update public.birropoly_properties property
  set owner_user_id = case when p_creditor_user_id is null then null else p_creditor_user_id end,
      owner_team = case when v_game.mode = 'teams' then v_creditor_team else null end,
      mortgaged = false,
      tavoli = 0,
      birrificio = false
  where property.game_id = p_game_id
    and (
      property.owner_user_id = v_user
      or (v_team is not null and property.owner_team = v_team)
    );

  update public.birropoly_teams team
  set balance = 0
  where team.game_id = p_game_id and team.team = v_team;

  update public.birropoly_players player
  set balance = 0,
      bankrupt = true,
      jail_rolls = 0
  where player.game_id = p_game_id
    and (player.user_id = v_user or (v_team is not null and player.team = v_team));

  perform private.birropoly_log(p_game_id, v_user, 'bankruptcy', jsonb_build_object(
    'userId', v_user, 'team', v_team, 'creditor', p_creditor_user_id
  ));

  if v_game.turn_user_id = v_user or (v_team is not null and v_game.turn_user_id in (
    select player.user_id from public.birropoly_players player
    where player.game_id = p_game_id and player.team = v_team
  )) then
    update public.birropoly_games
    set consecutive_doubles = 0,
        phase = case when v_game.phase in ('awaiting_purchase', 'auction', 'awaiting_team_vote', 'resolving_card')
                     then 'active'::public.birropoly_phase else v_game.phase end,
        pending_space = null,
        pending_card_id = null,
        pending_vote_kind = null,
        pending_vote_payload = null
    where game_id = p_game_id;
    perform private.birropoly_end_turn(p_game_id, false);
  end if;

  perform public.birropoly_finish_if_won(p_game_id);
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_declare_bankruptcy(uuid, text, uuid) from public;
grant execute on function public.birropoly_declare_bankruptcy(uuid, text, uuid) to authenticated;
