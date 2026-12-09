-- Birropoly — advanced gameplay: buildings, mortgages, jail, trading, team
-- decisions, host transfer, pause/resume and timeout resolution.

alter table public.birropoly_games
  add column vote_started_at timestamptz,
  add column paused_at timestamptz,
  add column phase_started_at timestamptz not null default now();

create table public.birropoly_approvals (
  game_id uuid not null references public.birropoly_games (game_id) on delete cascade,
  action_key text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  approve boolean not null,
  created_at timestamptz not null default now(),
  primary key (game_id, action_key, user_id)
);

alter table public.birropoly_approvals enable row level security;
revoke all on table public.birropoly_approvals from anon, authenticated;
grant select on table public.birropoly_approvals to authenticated;

create policy birropoly_approvals_select_member on public.birropoly_approvals
  for select to authenticated
  using ((select private.is_active_member()));

-- ---------------------------------------------------------------------------
-- Group / building helpers
-- ---------------------------------------------------------------------------

create or replace function private.birropoly_group_complete(
  p_game_id uuid,
  p_group_id text,
  p_owner_user uuid,
  p_owner_team public.team_name
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) > 0 and bool_and(
    (property.owner_user_id is not distinct from p_owner_user)
    and (property.owner_team is not distinct from p_owner_team)
    and not property.mortgaged
  )
  from public.birropoly_properties property
  join public.birropoly_spaces space on space.space_index = property.space_index
  where property.game_id = p_game_id
    and space.kind = 'property'
    and space.group_id = p_group_id;
$$;

revoke all on function private.birropoly_group_complete(uuid, text, uuid, public.team_name) from public;
grant execute on function private.birropoly_group_complete(uuid, text, uuid, public.team_name) to service_role;

create or replace function private.birropoly_team_approved(
  p_game public.birropoly_games,
  p_action_key text,
  p_active_user uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yes integer;
  v_no integer;
  v_active_team public.team_name;
begin
  if p_game.mode <> 'teams' then
    return true;
  end if;
  if p_action_key is null or btrim(p_action_key) = '' then
    return false;
  end if;

  select team into v_active_team
  from public.birropoly_players
  where game_id = p_game.game_id and user_id = p_active_user;

  select count(*) filter (where approval.approve),
         count(*) filter (where not approval.approve)
  into v_yes, v_no
  from public.birropoly_approvals approval
  join public.birropoly_players player
    on player.game_id = approval.game_id and player.user_id = approval.user_id
  where approval.game_id = p_game.game_id
    and approval.action_key = p_action_key
    and not player.bankrupt
    and (v_active_team is null or player.team = v_active_team);

  if v_yes + v_no = 0 then
    return false;
  end if;
  if v_yes > v_no then
    return true;
  end if;
  if v_yes = v_no then
    -- A tie is resolved by the active player's vote.
    return coalesce((
      select approval.approve
      from public.birropoly_approvals approval
      where approval.game_id = p_game.game_id
        and approval.action_key = p_action_key
        and approval.user_id = p_active_user
    ), false);
  end if;
  return false;
end;
$$;

revoke all on function private.birropoly_team_approved(public.birropoly_games, text, uuid) from public;
grant execute on function private.birropoly_team_approved(public.birropoly_games, text, uuid) to service_role;

create or replace function public.birropoly_approve_action(
  p_game_id uuid,
  p_action_key text,
  p_approve boolean,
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
  v_team public.team_name;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'approve');
  if p_action_key is null or char_length(p_action_key) < 8 or p_approve is null then
    raise exception 'Voto non valido' using errcode = '22023';
  end if;
  if v_game.mode <> 'teams' then
    raise exception 'Il voto serve solo in modalità squadre' using errcode = '55000';
  end if;

  select player.team into v_team
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;
  if v_team is null then
    raise exception 'Non appartieni a una squadra' using errcode = '42501';
  end if;

  insert into public.birropoly_approvals (game_id, action_key, user_id, approve)
  values (p_game_id, p_action_key, v_user, p_approve)
  on conflict (game_id, action_key, user_id) do update set approve = excluded.approve;

  perform private.birropoly_log(p_game_id, v_user, 'team_vote', jsonb_build_object(
    'actionKey', p_action_key, 'approve', p_approve
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_approve_action(uuid, text, boolean, text) from public;
grant execute on function public.birropoly_approve_action(uuid, text, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Buildings and mortgages
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_build(
  p_game_id uuid,
  p_space_index integer,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_property public.birropoly_properties%rowtype;
  v_space public.birropoly_spaces%rowtype;
  v_group public.birropoly_groups%rowtype;
  v_owner_user uuid;
  v_owner_team public.team_name;
  v_cost integer;
  v_level integer;
  v_other record;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'build');
  if v_game.phase <> 'active' or v_game.turn_user_id <> v_user then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato la costruzione' using errcode = '42501';
  end if;

  select property.* into v_property
  from public.birropoly_properties property
  where property.game_id = p_game_id and property.space_index = p_space_index;
  select space.* into v_space from public.birropoly_spaces space where space.space_index = p_space_index;
  if v_space.kind <> 'property' or v_property.space_index is null or v_property.mortgaged then
    raise exception 'Immobile non edificabile' using errcode = '22023';
  end if;

  v_owner_user := v_property.owner_user_id;
  v_owner_team := v_property.owner_team;
  if not private.birropoly_same_owner(v_game, v_owner_user, v_owner_team, v_user) then
    raise exception 'Non possiedi questo immobile' using errcode = '42501';
  end if;
  if not private.birropoly_group_complete(p_game_id, v_space.group_id, v_owner_user, v_owner_team) then
    raise exception 'Serve il gruppo di colore completo' using errcode = '55000';
  end if;

  select grp.* into v_group from public.birropoly_groups grp where grp.id = v_space.group_id;
  v_level := case when v_property.birrificio then 4 else v_property.tavoli end;
  if v_level > 4 then
    raise exception 'Costruzione massima raggiunta' using errcode = '55000';
  end if;

  for v_other in
    select property.* from public.birropoly_properties property
    join public.birropoly_spaces space on space.space_index = property.space_index
    where property.game_id = p_game_id
      and space.space_index <> p_space_index
      and space.kind = 'property'
      and space.group_id = v_space.group_id
      and property.owner_user_id is not distinct from v_owner_user
      and property.owner_team is not distinct from v_owner_team
  loop
    if (case when v_other.birrificio then 4 else v_other.tavoli end) < v_level then
      raise exception 'Distribuisci i Tavoli in modo uniforme' using errcode = '55000';
    end if;
  end loop;

  v_cost := v_group.building_cost;
  if private.birropoly_balance(v_game, v_user) < v_cost then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;
  perform private.birropoly_move(v_game, v_user, -v_cost, 'costruzione');

  if v_property.tavoli = 4 then
    update public.birropoly_properties
    set tavoli = 0, birrificio = true
    where game_id = p_game_id and space_index = p_space_index;
  else
    update public.birropoly_properties
    set tavoli = tavoli + 1
    where game_id = p_game_id and space_index = p_space_index;
  end if;

  perform private.birropoly_log(p_game_id, v_user, 'building', jsonb_build_object(
    'spaceIndex', p_space_index, 'cost', v_cost,
    'type', case when v_property.tavoli = 4 then 'birrificio' else 'tavolo' end
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_build(uuid, integer, text, text) from public;
grant execute on function public.birropoly_build(uuid, integer, text, text) to authenticated;

create or replace function public.birropoly_mortgage(
  p_game_id uuid,
  p_space_index integer,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_property public.birropoly_properties%rowtype;
  v_space public.birropoly_spaces%rowtype;
  v_other record;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'mortgage');
  if v_game.phase <> 'active' or v_game.turn_user_id <> v_user then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato l’ipoteca' using errcode = '42501';
  end if;

  select property.* into v_property
  from public.birropoly_properties property
  where property.game_id = p_game_id and property.space_index = p_space_index;
  select space.* into v_space from public.birropoly_spaces space where space.space_index = p_space_index;
  if v_property.space_index is null or v_property.mortgaged or v_space.mortgage_value is null then
    raise exception 'Immobile non ipotecabile' using errcode = '22023';
  end if;
  if not private.birropoly_same_owner(v_game, v_property.owner_user_id, v_property.owner_team, v_user) then
    raise exception 'Non possiedi questo immobile' using errcode = '42501';
  end if;

  for v_other in
    select property.* from public.birropoly_properties property
    join public.birropoly_spaces s on s.space_index = property.space_index
    where property.game_id = p_game_id
      and s.kind = 'property'
      and s.group_id = v_space.group_id
      and (property.owner_user_id is not distinct from v_property.owner_user_id
           and property.owner_team is not distinct from v_property.owner_team)
  loop
    if v_other.tavoli > 0 or v_other.birrificio then
      raise exception 'Vendi prima i Tavoli del gruppo' using errcode = '55000';
    end if;
  end loop;

  update public.birropoly_properties
  set mortgaged = true
  where game_id = p_game_id and space_index = p_space_index;
  perform private.birropoly_move(v_game, v_user, v_space.mortgage_value, 'ipoteca');

  perform private.birropoly_log(p_game_id, v_user, 'mortgage', jsonb_build_object(
    'spaceIndex', p_space_index, 'value', v_space.mortgage_value
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_mortgage(uuid, integer, text, text) from public;
grant execute on function public.birropoly_mortgage(uuid, integer, text, text) to authenticated;

create or replace function public.birropoly_unmortgage(
  p_game_id uuid,
  p_space_index integer,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_property public.birropoly_properties%rowtype;
  v_space public.birropoly_spaces%rowtype;
  v_cost integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'unmortgage');
  if v_game.phase <> 'active' or v_game.turn_user_id <> v_user then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato la riscossione' using errcode = '42501';
  end if;

  select property.* into v_property
  from public.birropoly_properties property
  where property.game_id = p_game_id and property.space_index = p_space_index;
  select space.* into v_space from public.birropoly_spaces space where space.space_index = p_space_index;
  if v_property.space_index is null or not v_property.mortgaged or v_space.mortgage_value is null then
    raise exception 'Immobile non ipotecato' using errcode = '22023';
  end if;
  if not private.birropoly_same_owner(v_game, v_property.owner_user_id, v_property.owner_team, v_user) then
    raise exception 'Non possiedi questo immobile' using errcode = '42501';
  end if;

  v_cost := ceil(v_space.mortgage_value * 1.1)::integer;
  if private.birropoly_balance(v_game, v_user) < v_cost then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;
  perform private.birropoly_move(v_game, v_user, -v_cost, 'riscatto');
  update public.birropoly_properties
  set mortgaged = false
  where game_id = p_game_id and space_index = p_space_index;
  perform private.birropoly_log(p_game_id, v_user, 'unmortgage', jsonb_build_object(
    'spaceIndex', p_space_index, 'cost', v_cost
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_unmortgage(uuid, integer, text, text) from public;
grant execute on function public.birropoly_unmortgage(uuid, integer, text, text) to authenticated;

create or replace function public.birropoly_sell_building(
  p_game_id uuid,
  p_space_index integer,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_property public.birropoly_properties%rowtype;
  v_space public.birropoly_spaces%rowtype;
  v_group public.birropoly_groups%rowtype;
  v_refund integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'sell_building');
  if v_game.phase <> 'active' or v_game.turn_user_id <> v_user then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato la vendita' using errcode = '42501';
  end if;

  select property.* into v_property
  from public.birropoly_properties property
  where property.game_id = p_game_id and property.space_index = p_space_index;
  select space.* into v_space from public.birropoly_spaces space where space.space_index = p_space_index;
  if v_property.space_index is null or v_space.group_id is null
     or (v_property.tavoli = 0 and not v_property.birrificio) then
    raise exception 'Nessun Tavolo da vendere' using errcode = '22023';
  end if;
  if not private.birropoly_same_owner(v_game, v_property.owner_user_id, v_property.owner_team, v_user) then
    raise exception 'Non possiedi questo immobile' using errcode = '42501';
  end if;

  select grp.* into v_group from public.birropoly_groups grp where grp.id = v_space.group_id;
  if v_property.birrificio then
    v_refund := (v_group.building_cost * 4) / 2;
    update public.birropoly_properties
    set birrificio = false, tavoli = 0
    where game_id = p_game_id and space_index = p_space_index;
  else
    v_refund := v_group.building_cost / 2;
    update public.birropoly_properties
    set tavoli = tavoli - 1
    where game_id = p_game_id and space_index = p_space_index;
  end if;

  perform private.birropoly_move(v_game, v_user, v_refund, 'vendita_tavolo');
  perform private.birropoly_log(p_game_id, v_user, 'building_sold', jsonb_build_object(
    'spaceIndex', p_space_index, 'refund', v_refund
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_sell_building(uuid, integer, text, text) from public;
grant execute on function public.birropoly_sell_building(uuid, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Jail
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_jail_decision(
  p_game_id uuid,
  p_choice text,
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
  v_jail_rolls integer;
  v_cards integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'jail_decision');
  if v_game.turn_user_id <> v_user or v_game.phase <> 'active' then
    raise exception 'Non è il tuo turno' using errcode = '42501';
  end if;
  select player.jail_rolls, player.jail_cards into v_jail_rolls, v_cards
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;
  if v_jail_rolls = 0 then
    raise exception 'Non sei in Centro di Disintossicazione' using errcode = '55000';
  end if;

  case p_choice
    when 'pay' then
      perform private.birropoly_move(v_game, v_user, -50, 'cauzione');
    when 'card' then
      if v_cards < 1 then
        raise exception 'Non hai una carta di uscita' using errcode = '55000';
      end if;
      update public.birropoly_players set jail_cards = jail_cards - 1
      where game_id = p_game_id and user_id = v_user;
    when 'roll' then
      null;
    else
      raise exception 'Scelta non valida' using errcode = '22023';
  end case;

  update public.birropoly_players set jail_rolls = 0
  where game_id = p_game_id and user_id = v_user;
  perform private.birropoly_log(p_game_id, v_user, 'jail_decision', jsonb_build_object('choice', p_choice));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_jail_decision(uuid, text, text) from public;
grant execute on function public.birropoly_jail_decision(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Trading
-- ---------------------------------------------------------------------------

create or replace function private.birropoly_trade_assets_valid(
  p_game_id uuid,
  p_trade_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trade public.birropoly_trades%rowtype;
  v_from_user uuid;
  v_to_user uuid;
  v_from_team public.team_name;
  v_to_team public.team_name;
  v_item jsonb;
  v_space integer;
begin
  select trade.* into v_trade from public.birropoly_trades trade where trade.id = p_trade_id;
  if v_trade.id is null or v_trade.status <> 'pending' then
    return false;
  end if;

  select player.user_id, player.team into v_from_user, v_from_team
  from public.birropoly_players player
  where player.game_id = p_trade.game_id and player.user_id = v_trade.from_user_id;
  select player.user_id, player.team into v_to_user, v_to_team
  from public.birropoly_players player
  where player.game_id = p_trade.game_id and player.user_id = v_trade.to_user_id;

  if v_from_user is null or v_to_user is null then
    return false;
  end if;
  if v_from_team is not null and v_from_team = v_to_team then
    return false;
  end if;

  for v_item in select value from jsonb_array_elements(
    case when jsonb_typeof(v_trade.offer->'spaces') = 'array' then v_trade.offer->'spaces' else '[]'::jsonb end
  ) as value
  loop
    v_space := (v_item #>> '{}')::integer;
    if not exists (
      select 1 from public.birropoly_properties property
      where property.game_id = p_trade.game_id
        and property.space_index = v_space
        and (property.owner_user_id is not distinct from v_from_user
             and property.owner_team is not distinct from v_from_team)
    ) then
      return false;
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(
    case when jsonb_typeof(v_trade.request->'spaces') = 'array' then v_trade.request->'spaces' else '[]'::jsonb end
  ) as value
  loop
    v_space := (v_item #>> '{}')::integer;
    if not exists (
      select 1 from public.birropoly_properties property
      where property.game_id = p_trade.game_id
        and property.space_index = v_space
        and (property.owner_user_id is not distinct from v_to_user
             and property.owner_team is not distinct from v_to_team)
    ) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

revoke all on function private.birropoly_trade_assets_valid(uuid, uuid) from public;
grant execute on function private.birropoly_trade_assets_valid(uuid, uuid) to service_role;

create or replace function public.birropoly_propose_trade(
  p_game_id uuid,
  p_to_user_id uuid,
  p_offer jsonb,
  p_request jsonb,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_trade_id uuid;
  v_from_team public.team_name;
  v_to_team public.team_name;
  v_money integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'propose_trade');
  if v_game.phase not in ('active', 'awaiting_purchase', 'awaiting_team_vote') then
    raise exception 'Non puoi proporre uno scambio ora' using errcode = '55000';
  end if;
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato lo scambio' using errcode = '42501';
  end if;

  select player.team into v_from_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;
  select player.team into v_to_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = p_to_user_id;

  if v_to_team is null or (v_from_team is not null and v_from_team = v_to_team) then
    raise exception 'Scambio valido solo con una squadra avversaria' using errcode = '22023';
  end if;
  if jsonb_typeof(p_offer) <> 'object' or jsonb_typeof(p_request) <> 'object' then
    raise exception 'Offerta non valida' using errcode = '22023';
  end if;

  v_money := coalesce((p_offer->>'money')::integer, 0);
  if v_money < 0 or private.birropoly_balance(v_game, v_user) < v_money then
    raise exception 'Salsicce insufficienti' using errcode = '22023';
  end if;
  v_money := coalesce((p_request->>'money')::integer, 0);
  if v_money < 0 or private.birropoly_balance(v_game, p_to_user_id) < v_money then
    raise exception 'L’avversario non ha abbastanza Salsicce' using errcode = '22023';
  end if;

  insert into public.birropoly_trades (game_id, from_user_id, to_user_id, offer, request)
  values (p_game_id, v_user, p_to_user_id, p_offer, p_request)
  returning id into v_trade_id;

  perform private.birropoly_log(p_game_id, v_user, 'trade_proposed', jsonb_build_object(
    'tradeId', v_trade_id, 'to', p_to_user_id, 'offer', p_offer, 'request', p_request
  ));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_propose_trade(uuid, uuid, jsonb, jsonb, text, text) from public;
grant execute on function public.birropoly_propose_trade(uuid, uuid, jsonb, jsonb, text, text) to authenticated;

create or replace function public.birropoly_respond_trade(
  p_game_id uuid,
  p_trade_id uuid,
  p_approve boolean,
  p_approval_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birropoly_games;
  v_trade public.birropoly_trades%rowtype;
  v_item jsonb;
  v_space integer;
  v_from_team public.team_name;
  v_to_team public.team_name;
  v_amount integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'respond_trade');
  if not private.birropoly_team_approved(v_game, p_approval_key, v_user) then
    raise exception 'La squadra non ha approvato lo scambio' using errcode = '42501';
  end if;

  select trade.* into v_trade from public.birropoly_trades trade where trade.id = p_trade_id;
  if v_trade.id is null or v_trade.game_id <> p_game_id or v_trade.status <> 'pending'
     or v_trade.to_user_id <> v_user then
    raise exception 'Scambio non valido' using errcode = '22023';
  end if;

  if not p_approve then
    update public.birropoly_trades set status = 'declined', resolved_at = now() where id = p_trade_id;
    perform private.birropoly_log(p_game_id, v_user, 'trade_declined', jsonb_build_object('tradeId', p_trade_id));
    return public.birropoly_get_state(p_game_id);
  end if;

  if not private.birropoly_trade_assets_valid(p_game_id, p_trade_id) then
    raise exception 'Uno degli immobili non è più disponibile' using errcode = '55000';
  end if;

  select player.team into v_from_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_trade.from_user_id;
  select player.team into v_to_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_trade.to_user_id;

  for v_item in select value from jsonb_array_elements(
    case when jsonb_typeof(v_trade.offer->'spaces') = 'array' then v_trade.offer->'spaces' else '[]'::jsonb end
  ) as value
  loop
    v_space := (v_item #>> '{}')::integer;
    update public.birropoly_properties
    set owner_user_id = case when v_game.mode = 'individual' then v_trade.to_user_id else null end,
        owner_team = case when v_game.mode = 'teams' then v_to_team else null end
    where game_id = p_game_id and space_index = v_space;
  end loop;

  for v_item in select value from jsonb_array_elements(
    case when jsonb_typeof(v_trade.request->'spaces') = 'array' then v_trade.request->'spaces' else '[]'::jsonb end
  ) as value
  loop
    v_space := (v_item #>> '{}')::integer;
    update public.birropoly_properties
    set owner_user_id = case when v_game.mode = 'individual' then v_trade.from_user_id else null end,
        owner_team = case when v_game.mode = 'teams' then v_from_team else null end
    where game_id = p_game_id and space_index = v_space;
  end loop;

  v_amount := coalesce((v_trade.offer->>'money')::integer, 0);
  if v_amount > 0 then
    perform private.birropoly_transfer(v_game, v_trade.from_user_id, v_trade.to_user_id, v_amount, 'scambio');
  end if;
  v_amount := coalesce((v_trade.request->>'money')::integer, 0);
  if v_amount > 0 then
    perform private.birropoly_transfer(v_game, v_trade.to_user_id, v_trade.from_user_id, v_amount, 'scambio');
  end if;

  update public.birropoly_trades set status = 'executed', resolved_at = now() where id = p_trade_id;
  perform private.birropoly_log(p_game_id, v_user, 'trade_executed', jsonb_build_object('tradeId', p_trade_id));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_respond_trade(uuid, uuid, boolean, text, text) from public;
grant execute on function public.birropoly_respond_trade(uuid, uuid, boolean, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Team decision for landing on an unowned property
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_team_vote(
  p_game_id uuid,
  p_approve boolean,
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
  v_team public.team_name;
  v_active_team public.team_name;
  v_yes integer;
  v_no integer;
  v_total integer;
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'team_vote');
  if v_game.phase <> 'awaiting_team_vote' or p_approve is null then
    raise exception 'Non c’è una votazione aperta' using errcode = '55000';
  end if;

  select player.team into v_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_user;
  select player.team into v_active_team from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = v_game.turn_user_id;
  if v_team is null or v_team is distinct from v_active_team then
    raise exception 'Votano solo i membri della squadra di turno' using errcode = '42501';
  end if;

  insert into public.birropoly_votes (game_id, user_id, vote_round, approve)
  values (p_game_id, v_user, v_game.pending_vote_round, p_approve)
  on conflict (game_id, user_id, vote_round) do update set approve = excluded.approve;

  select count(*) filter (where vote.approve), count(*) filter (where not vote.approve), count(*)
  into v_yes, v_no, v_total
  from public.birropoly_votes vote
  where vote.game_id = p_game_id and vote.vote_round = v_game.pending_vote_round;

  select count(*) into v_total
  from public.birropoly_players player
  where player.game_id = p_game_id and player.team = v_team and not player.bankrupt;

  perform private.birropoly_log(p_game_id, v_user, 'team_vote', jsonb_build_object(
    'round', v_game.pending_vote_round, 'approve', p_approve
  ));

  if v_yes > v_no and v_yes >= ceil(v_total / 2.0) then
    perform private.birropoly_apply_team_buy(p_game_id, true);
  elsif v_no > v_yes then
    perform private.birropoly_apply_team_buy(p_game_id, false);
  end if;

  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_team_vote(uuid, boolean, text) from public;
grant execute on function public.birropoly_team_vote(uuid, boolean, text) to authenticated;

create or replace function public.birropoly_team_decide(
  p_game_id uuid,
  p_approve boolean,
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
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'team_decide');
  if v_game.phase <> 'awaiting_team_vote' or v_game.turn_user_id <> v_user or p_approve is null then
    raise exception 'Solo il giocatore di turno può decidere in caso di parità' using errcode = '42501';
  end if;
  perform private.birropoly_apply_team_buy(p_game_id, p_approve);
  perform private.birropoly_log(p_game_id, v_user, 'team_tiebreak', jsonb_build_object('approve', p_approve));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_team_decide(uuid, boolean, text) from public;
grant execute on function public.birropoly_team_decide(uuid, boolean, text) to authenticated;

create or replace function private.birropoly_apply_team_buy(
  p_game_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birropoly_games;
  v_space_index integer;
  v_price integer;
  v_team public.team_name;
  v_auction_id uuid;
begin
  select game.* into v_game from public.birropoly_games game where game.game_id = p_game_id;
  v_space_index := v_game.pending_space;

  if p_approve then
    select space.price into v_price from public.birropoly_spaces space where space.space_index = v_space_index;
    select player.team into v_team from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = v_game.turn_user_id;

    if private.birropoly_balance(v_game, v_game.turn_user_id) >= v_price then
      perform private.birropoly_move(v_game, v_game.turn_user_id, -v_price, 'acquisto');
      update public.birropoly_properties
      set owner_team = v_team
      where game_id = p_game_id and space_index = v_space_index
        and owner_user_id is null and owner_team is null;
      perform private.birropoly_log(p_game_id, v_game.turn_user_id, 'property_bought', jsonb_build_object(
        'spaceIndex', v_space_index, 'price', v_price, 'team', v_team
      ));
    else
      perform private.birropoly_log(p_game_id, v_game.turn_user_id, 'team_purchase_failed', jsonb_build_object(
        'spaceIndex', v_space_index, 'price', v_price
      ));
      p_approve := false;
    end if;
  end if;

  if not p_approve then
    insert into public.birropoly_auctions (game_id, space_index, ends_at)
    values (p_game_id, v_space_index, now() + (v_game.auction_seconds || ' seconds')::interval)
    returning id into v_auction_id;
    perform private.birropoly_log(p_game_id, v_game.turn_user_id, 'auction_started', jsonb_build_object(
      'auctionId', v_auction_id, 'spaceIndex', v_space_index
    ));
  end if;

  update public.birropoly_games
  set phase = 'auction', vote_started_at = null,
      pending_vote_kind = null, pending_vote_payload = null,
      phase_started_at = now()
  where game_id = p_game_id;
end;
$$;

revoke all on function private.birropoly_apply_team_buy(uuid, boolean) from public;
grant execute on function private.birropoly_apply_team_buy(uuid, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Host transfer, pause/resume
-- ---------------------------------------------------------------------------

create or replace function public.birropoly_transfer_host(
  p_game_id uuid,
  p_user_id uuid,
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
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'transfer_host');
  if v_game.host_id <> v_user and not exists (
    select 1 from public.memberships m where m.user_id = v_user and m.role in ('creator', 'admin')
  ) then
    raise exception 'Solo l’organizzatore può trasferire la gestione' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.birropoly_players player
    where player.game_id = p_game_id and player.user_id = p_user_id and not player.bankrupt
  ) then
    raise exception 'Giocatore non valido' using errcode = '22023';
  end if;

  update public.birropoly_games set host_id = p_user_id where game_id = p_game_id;
  perform private.birropoly_log(p_game_id, v_user, 'host_transferred', jsonb_build_object('host', p_user_id));
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_transfer_host(uuid, uuid, text) from public;
grant execute on function public.birropoly_transfer_host(uuid, uuid, text) to authenticated;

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
  if v_game.phase not in ('active', 'awaiting_purchase', 'auction', 'resolving_card') then
    raise exception 'Partita non pausabile' using errcode = '55000';
  end if;
  update public.birropoly_games set phase = 'paused', paused_at = now() where game_id = p_game_id;
  perform private.birropoly_log(p_game_id, v_user, 'game_paused', '{}'::jsonb);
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
begin
  v_game := private.birropoly_begin_action(p_game_id, v_user, p_idempotency_key, 'resume');
  if v_game.host_id <> v_user then
    raise exception 'Solo l’organizzatore può riprendere la partita' using errcode = '42501';
  end if;
  if v_game.phase <> 'paused' then
    raise exception 'La partita non è in pausa' using errcode = '55000';
  end if;
  update public.birropoly_games set phase = 'active', paused_at = null where game_id = p_game_id;
  perform private.birropoly_log(p_game_id, v_user, 'game_resumed', '{}'::jsonb);
  return public.birropoly_get_state(p_game_id);
end;
$$;

revoke all on function public.birropoly_resume(uuid, text) from public;
grant execute on function public.birropoly_resume(uuid, text) to authenticated;

-- Card effect application is shared by the public action and by the timeout
-- sweep, so an absent player never blocks the game.
create or replace function private.birropoly_apply_card(
  p_game public.birropoly_games,
  p_user uuid,
  p_card_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_card public.birropoly_cards%rowtype;
  v_effect jsonb;
  v_amount integer;
  v_other record;
begin
  select card.* into v_card from public.birropoly_cards card where card.id = p_card_id;
  if v_card.id is null then
    return;
  end if;
  v_effect := v_card.effect;
  v_amount := coalesce((v_effect->>'amount')::integer, 0);

  case v_effect->>'kind'
    when 'pay' then
      perform private.birropoly_move(p_game, p_user, -v_amount, 'carta');
    when 'receive' then
      perform private.birropoly_move(p_game, p_user, v_amount, 'carta');
    when 'pay_each', 'collect_each' then
      for v_other in
        select player.user_id from public.birropoly_players player
        where player.game_id = p_game.game_id
          and player.user_id <> p_user and not player.bankrupt
      loop
        if v_effect->>'kind' = 'pay_each' then
          perform private.birropoly_transfer(p_game, p_user, v_other.user_id, v_amount, 'carta');
        else
          perform private.birropoly_transfer(p_game, v_other.user_id, p_user, v_amount, 'carta');
        end if;
      end loop;
    when 'go_to_jail' then
      perform private.birropoly_go_to_jail(p_game, p_user);
    when 'go_to_start' then
      update public.birropoly_players set position = 0
      where game_id = p_game.game_id and user_id = p_user;
      perform private.birropoly_move(p_game, p_user, 200, 'partenza');
    when 'jail_card' then
      update public.birropoly_players set jail_cards = jail_cards + 1
      where game_id = p_game.game_id and user_id = p_user;
    else
      raise exception 'Effetto carta non riconosciuto' using errcode = '22023';
  end case;

  perform private.birropoly_log(p_game.game_id, p_user, 'card_resolved', jsonb_build_object(
    'cardId', v_card.id, 'deck', v_card.deck, 'text', v_card.text_it, 'effect', v_effect
  ));
end;
$$;

revoke all on function private.birropoly_apply_card(public.birropoly_games, uuid, text) from public;
grant execute on function private.birropoly_apply_card(public.birropoly_games, uuid, text) to service_role;
