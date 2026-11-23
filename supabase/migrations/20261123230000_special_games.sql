-- Birre Calde — special games (Bet, Wheel, Impostor)
--
-- Shared foundation: games with invitations that expire after 24 hours, a
-- participant set locked at start, and all money moved through the append-only
-- Birre ledger. Stakes and prizes are reserved by negative ledger rows and
-- refunded or paid by positive rows; every movement has its own event id so a
-- retry cannot duplicate it.
--
-- Decisions applied:
--   * Bet: the creator records a winning option or an explicit refund after
--     close. If nothing is recorded within 24 hours, a lazy sweep refunds all
--     stakes. Winning bettors split the whole pool; floor shares leave any
--     remainder to the earliest winning bettor by user id, so no Birre vanish.
--   * Invitations are accepted or declined by each invitee. Expired and
--     declined invites can be removed and replaced by the creator. The game
--     starts only when no invitation is still pending.
--   * Impostor: each player sees only their own role until voting closes; then
--     all roles and the vote tally are revealed and prizes are paid.
--
-- Security: every state transition, balance check, random draw, and payout runs
-- in SECURITY DEFINER functions. The client never submits a balance, odds, a
-- role, a winner, or an amount.

-- Point reasons for reserving and refunding creator-funded prizes.
alter type public.point_reason add value if not exists 'wheel_reserve';
alter type public.point_reason add value if not exists 'wheel_refund';
alter type public.point_reason add value if not exists 'impostor_reserve';
alter type public.point_reason add value if not exists 'impostor_refund';

create type public.game_kind as enum ('bet', 'wheel', 'impostor');
create type public.game_status as enum (
  'inviting', 'active', 'closed', 'finished', 'cancelled', 'voided'
);
create type public.game_invite_status as enum (
  'pending', 'accepted', 'declined', 'expired'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.special_games (
  id uuid primary key default gen_random_uuid(),
  kind public.game_kind not null,
  creator_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  status public.game_status not null default 'inviting',
  prize integer,
  options text[],
  closes_at timestamptz,
  closed_at timestamptz,
  resolved_at timestamptz,
  winning_option integer,
  refunded boolean not null default false,
  impostor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint special_games_title check (char_length(btrim(title)) between 3 and 140),
  constraint special_games_prize check (prize is null or (prize > 0 and prize <= 100000)),
  constraint special_games_options check (
    case
      when kind = 'bet' then
        options is not null and coalesce(array_length(options, 1), 0) between 2 and 6
        and closes_at is not null
      else options is null and closes_at is null
    end
  ),
  constraint special_games_impostor_prize check (
    kind <> 'impostor' or prize is null or prize <= 100
  ),
  constraint special_games_outcome check (
    (winning_option is null or (kind = 'bet' and winning_option < array_length(options, 1)))
    and (not refunded or kind = 'bet')
  )
);

create index special_games_status_idx on public.special_games (status, created_at desc);

create table public.game_invitations (
  game_id uuid not null references public.special_games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.game_invite_status not null default 'pending',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  responded_at timestamptz,
  primary key (game_id, user_id),
  constraint game_invitations_response check (
    (status = 'pending' and responded_at is null)
    or (status <> 'pending' and responded_at is not null)
  )
);

create index game_invitations_expiry_idx on public.game_invitations (status, expires_at);

create table public.game_participants (
  game_id uuid not null references public.special_games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

create table public.game_bets (
  game_id uuid not null references public.special_games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  option_index integer not null,
  stake integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id),
  constraint game_bets_stake check (stake > 0 and stake <= 100000)
);

create trigger game_bets_set_updated_at
  before update on public.game_bets
  for each row execute function private.set_updated_at();

create table public.game_votes (
  game_id uuid not null references public.special_games (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_id, voter_id)
);

-- One row per Birre movement, used as the ledger source id so each adjustment
-- has a unique key and retries are idempotent.
create table public.game_ledger_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.special_games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function private.game_balance(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(transaction.amount), 0)::bigint
  from public.point_transactions transaction
  where transaction.user_id = p_user;
$$;

revoke all on function private.game_balance(uuid) from public;
grant execute on function private.game_balance(uuid) to service_role;

-- Records a movement and returns its unique source id. The caller must have
-- already validated the amount and checked the balance.
create or replace function private.game_move(
  p_game_id uuid,
  p_user uuid,
  p_amount integer,
  p_reason public.point_reason,
  p_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  insert into public.game_ledger_events (game_id, user_id, kind)
  values (p_game_id, p_user, p_kind)
  returning id into v_event_id;

  perform private.record_point(
    p_user, p_amount, p_reason, v_event_id, p_kind, null, null
  );
end;
$$;

revoke all on function private.game_move(uuid, uuid, integer, public.point_reason, text) from public;
grant execute on function private.game_move(uuid, uuid, integer, public.point_reason, text) to service_role;

-- Refunds every outstanding stake and reserved prize. Called by cancel, void,
-- invalid outcomes, and the expiry sweep. Idempotent because it deletes the
-- source rows after refunding.
create or replace function private.refund_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.special_games%rowtype;
  v_bet record;
  v_participant record;
begin
  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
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

    delete from public.game_bets where game_id = p_game_id;
  elsif v_game.kind in ('wheel', 'impostor') then
    for v_participant in
      select participant.user_id
      from public.game_participants participant
      where participant.game_id = p_game_id
        and participant.user_id = v_game.creator_id
    loop
      perform private.game_move(
        p_game_id,
        v_game.creator_id,
        v_game.prize,
        case when v_game.kind = 'wheel'
          then 'wheel_refund'::public.point_reason
          else 'impostor_refund'::public.point_reason
        end,
        'prize_refund'
      );
    end loop;
  end if;
end;
$$;

revoke all on function private.refund_game(uuid) from public;
grant execute on function private.refund_game(uuid) to service_role;

-- Marks unanswered invites as expired. Called lazily on page load.
create or replace function private.sweep_game_invites()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.game_invitations
  set status = 'expired', responded_at = now()
  where status = 'pending'
    and expires_at <= now();
end;
$$;

revoke all on function private.sweep_game_invites() from public;
grant execute on function private.sweep_game_invites() to service_role;

-- Bets with no recorded outcome 24 hours after close are refunded automatically.
create or replace function private.sweep_expired_bets()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game_id uuid;
begin
  for v_game_id in
    select game.id
    from public.special_games game
    where game.kind = 'bet'
      and game.status = 'closed'
      and game.closed_at + interval '24 hours' <= now()
  loop
    perform private.refund_game(v_game_id);

    update public.special_games
    set status = 'finished',
        refunded = true,
        resolved_at = now()
    where id = v_game_id;
  end loop;
end;
$$;

revoke all on function private.sweep_expired_bets() from public;
grant execute on function private.sweep_expired_bets() to service_role;

create or replace function public.sweep_games()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();
end;
$$;

revoke all on function public.sweep_games() from public;
grant execute on function public.sweep_games() to authenticated;

-- ---------------------------------------------------------------------------
-- Creation and invitations
-- ---------------------------------------------------------------------------

create or replace function public.create_bet(
  p_title text,
  p_options text[],
  p_closes_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_options text[];
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  v_options := array(
    select btrim(option)
    from unnest(coalesce(p_options, '{}'::text[])) as option
    where btrim(option) <> ''
  );

  if coalesce(array_length(v_options, 1), 0) < 2
    or array_length(v_options, 1) > 6
  then
    raise exception 'A bet needs between 2 and 6 options' using errcode = '22023';
  end if;

  if (select count(distinct lower(option)) from unnest(v_options) as option)
      <> array_length(v_options, 1) then
    raise exception 'Bet options must be distinct' using errcode = '22023';
  end if;

  if p_closes_at is null
    or p_closes_at <= now()
    or p_closes_at > now() + interval '7 days'
  then
    raise exception 'Closing time must be within seven days'
      using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, options, closes_at)
  values ('bet', v_user, v_title, v_options, p_closes_at)
  returning id into v_game_id;

  insert into public.game_participants (game_id, user_id)
  values (v_game_id, v_user);

  return v_game_id;
end;
$$;

revoke all on function public.create_bet(text, text[], timestamptz) from public;
grant execute on function public.create_bet(text, text[], timestamptz) to authenticated;

create or replace function public.create_wheel(p_title text, p_prize integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  if p_prize is null or p_prize <= 0 then
    raise exception 'A positive prize is required' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, prize)
  values ('wheel', v_user, v_title, p_prize)
  returning id into v_game_id;

  insert into public.game_participants (game_id, user_id)
  values (v_game_id, v_user);

  return v_game_id;
end;
$$;

revoke all on function public.create_wheel(text, integer) from public;
grant execute on function public.create_wheel(text, integer) to authenticated;

create or replace function public.create_impostor(p_title text, p_prize integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  if p_prize is null or p_prize < 1 or p_prize > 100 then
    raise exception 'The Impostor prize must be between 1 and 100 Birre'
      using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, prize)
  values ('impostor', v_user, v_title, p_prize)
  returning id into v_game_id;

  insert into public.game_participants (game_id, user_id)
  values (v_game_id, v_user);

  return v_game_id;
end;
$$;

revoke all on function public.create_impostor(text, integer) from public;
grant execute on function public.create_impostor(text, integer) to authenticated;

create or replace function public.invite_to_game(p_game_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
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

  if v_game.creator_id <> v_user then
    raise exception 'Only the creator can invite players' using errcode = '42501';
  end if;

  if v_game.status <> 'inviting' then
    raise exception 'The game has already started' using errcode = '55000';
  end if;

  if p_user is null
    or p_user = v_user
    or not exists (
      select 1 from public.memberships m
      where m.user_id = p_user and m.status = 'active'
    )
  then
    raise exception 'Invalid invitee' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id
      and participant.user_id = p_user
  ) then
    raise exception 'That member is already in the game' using errcode = '22023';
  end if;

  insert into public.game_invitations (game_id, user_id)
  values (p_game_id, p_user)
  on conflict (game_id, user_id) do update
  set status = 'pending',
      created_at = now(),
      expires_at = now() + interval '24 hours',
      responded_at = null
  where public.game_invitations.status <> 'pending';
end;
$$;

revoke all on function public.invite_to_game(uuid, uuid) from public;
grant execute on function public.invite_to_game(uuid, uuid) to authenticated;

create or replace function public.respond_game_invite(p_game_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.game_invitations%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_accept is null then
    raise exception 'A decision is required' using errcode = '22023';
  end if;

  select invite.*
  into v_invite
  from public.game_invitations invite
  where invite.game_id = p_game_id
    and invite.user_id = v_user
  for update;

  if v_invite.game_id is null then
    raise exception 'Invitation not found' using errcode = '22023';
  end if;

  if v_invite.status <> 'pending' or v_invite.expires_at <= now() then
    raise exception 'Invitation is no longer pending' using errcode = '55000';
  end if;

  update public.game_invitations
  set status = case when p_accept then 'accepted'::public.game_invite_status
                    else 'declined'::public.game_invite_status end,
      responded_at = now()
  where game_id = p_game_id
    and user_id = v_user;

  if p_accept then
    insert into public.game_participants (game_id, user_id)
    values (p_game_id, v_user)
    on conflict (game_id, user_id) do nothing;
  end if;
end;
$$;

revoke all on function public.respond_game_invite(uuid, boolean) from public;
grant execute on function public.respond_game_invite(uuid, boolean) to authenticated;

create or replace function public.remove_game_invite(p_game_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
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
    raise exception 'Only the creator can manage invitations'
      using errcode = '42501';
  end if;

  if v_game.status <> 'inviting' then
    raise exception 'The game has already started' using errcode = '55000';
  end if;

  delete from public.game_invitations
  where game_id = p_game_id
    and user_id = p_user
    and status in ('declined', 'expired');

  delete from public.game_participants
  where game_id = p_game_id
    and user_id = p_user
    and not exists (
      select 1 from public.game_invitations invite
      where invite.game_id = p_game_id
        and invite.user_id = p_user
        and invite.status = 'accepted'
    );
end;
$$;

revoke all on function public.remove_game_invite(uuid, uuid) from public;
grant execute on function public.remove_game_invite(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Start and cancellation
-- ---------------------------------------------------------------------------

create or replace function public.start_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_count integer;
  v_impostor uuid;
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
    raise exception 'Only the creator can start the game' using errcode = '42501';
  end if;

  if v_game.status <> 'inviting' then
    raise exception 'The game has already started' using errcode = '55000';
  end if;

  if exists (
    select 1 from public.game_invitations invite
    where invite.game_id = p_game_id and invite.status = 'pending'
  ) then
    raise exception 'Some invitations are still pending' using errcode = '55000';
  end if;

  select count(*)::integer
  into v_count
  from public.game_participants participant
  where participant.game_id = p_game_id;

  if v_game.kind = 'impostor' and v_count < 4 then
    raise exception 'Impostor needs at least four participants'
      using errcode = '55000';
  end if;

  if v_game.kind <> 'impostor' and v_count < 2 then
    raise exception 'The game needs at least two participants'
      using errcode = '55000';
  end if;

  if v_game.kind in ('wheel', 'impostor') then
    if private.game_balance(v_user) < v_game.prize then
      raise exception 'Not enough Birre for the prize' using errcode = '55000';
    end if;

    perform private.game_move(
      p_game_id, v_user, -v_game.prize,
      case when v_game.kind = 'wheel'
        then 'wheel_reserve'::public.point_reason
        else 'impostor_reserve'::public.point_reason
      end,
      'prize_reserve'
    );
  end if;

  if v_game.kind = 'impostor' then
    select participant.user_id
    into v_impostor
    from public.game_participants participant
    where participant.game_id = p_game_id
    order by random()
    limit 1;

    update public.special_games
    set status = 'active', impostor_id = v_impostor
    where id = p_game_id;
  else
    update public.special_games
    set status = 'active'
    where id = p_game_id;
  end if;
end;
$$;

revoke all on function public.start_game(uuid) from public;
grant execute on function public.start_game(uuid) to authenticated;

create or replace function public.cancel_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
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
    raise exception 'Only the creator can cancel the game' using errcode = '42501';
  end if;

  if v_game.status not in ('inviting', 'active', 'closed') then
    raise exception 'The game can no longer be cancelled' using errcode = '55000';
  end if;

  perform private.refund_game(p_game_id);

  update public.special_games
  set status = 'cancelled', resolved_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.cancel_game(uuid) from public;
grant execute on function public.cancel_game(uuid) to authenticated;

create or replace function public.void_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.special_games%rowtype;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.status not in ('active', 'closed') then
    raise exception 'Only a started, unresolved game can be voided'
      using errcode = '55000';
  end if;

  perform private.refund_game(p_game_id);

  update public.special_games
  set status = 'voided', resolved_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.void_game(uuid) from public;
grant execute on function public.void_game(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Bet
-- ---------------------------------------------------------------------------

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
  select opt.position - 1, opt.label,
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
  ) counted on counted.option_index = opt.position - 1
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

  if v_game.creator_id = v_user then
    raise exception 'The creator cannot bet on their own bet' using errcode = '42501';
  end if;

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

  v_balance := private.game_balance(v_user)
    + coalesce(v_existing.stake, 0);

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

create or replace function public.close_bet(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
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
end;
$$;

revoke all on function public.close_bet(uuid) from public;
grant execute on function public.close_bet(uuid) to authenticated;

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
    -- No winning bets: the whole pool is refunded.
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

  -- Pay any leftover Birre to the earliest winning bettor so the full pool is
  -- distributed and no house cut is created.
  if v_total > v_sum then
    perform private.game_move(
      p_game_id, v_first_user, v_total - v_sum,
      'bet_payout', 'bet_payout_remainder'
    );
  end if;

  delete from public.game_bets where game_id = p_game_id;

  update public.special_games
  set status = 'finished', winning_option = p_option, resolved_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.record_bet_outcome(uuid, integer, boolean) from public;
grant execute on function public.record_bet_outcome(uuid, integer, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Wheel
-- ---------------------------------------------------------------------------

create or replace function public.draw_wheel(p_game_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_winner uuid;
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
    raise exception 'Only the creator can draw the wheel' using errcode = '42501';
  end if;

  if v_game.kind <> 'wheel' or v_game.status <> 'active' then
    raise exception 'The wheel is not active' using errcode = '55000';
  end if;

  select participant.user_id
  into v_winner
  from public.game_participants participant
  where participant.game_id = p_game_id
  order by random()
  limit 1;

  perform private.game_move(
    p_game_id, v_winner, v_game.prize, 'wheel_prize', 'wheel_payout'
  );

  update public.special_games
  set status = 'finished', resolved_at = now()
  where id = p_game_id;

  return v_winner;
end;
$$;

revoke all on function public.draw_wheel(uuid) from public;
grant execute on function public.draw_wheel(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Impostor
-- ---------------------------------------------------------------------------

create or replace function public.cast_impostor_vote(p_game_id uuid, p_target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.kind <> 'impostor' or v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) then
    raise exception 'Only participants can vote' using errcode = '42501';
  end if;

  if p_target is null or not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = p_target
  ) then
    raise exception 'The vote target must be a participant' using errcode = '22023';
  end if;

  insert into public.game_votes (game_id, voter_id, target_id)
  values (p_game_id, v_user, p_target)
  on conflict (game_id, voter_id) do update
  set target_id = excluded.target_id, created_at = now();
end;
$$;

revoke all on function public.cast_impostor_vote(uuid, uuid) from public;
grant execute on function public.cast_impostor_vote(uuid, uuid) to authenticated;

create or replace function public.close_impostor(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_valid integer;
  v_for_impostor integer;
  v_group_won boolean;
  v_player record;
  v_share integer;
  v_left integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.kind <> 'impostor' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.creator_id <> v_user then
    raise exception 'Only the creator can close the vote' using errcode = '42501';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  select count(*)::integer
  into v_valid
  from public.game_votes vote
  join public.game_participants participant
    on participant.game_id = vote.game_id and participant.user_id = vote.target_id
  where vote.game_id = p_game_id;

  if v_valid = 0 then
    raise exception 'No valid votes have been cast' using errcode = '55000';
  end if;

  select count(*)::integer
  into v_for_impostor
  from public.game_votes vote
  where vote.game_id = p_game_id
    and vote.target_id = v_game.impostor_id;

  v_group_won := v_for_impostor * 2 > v_valid;

  if v_group_won then
    select count(*)::integer
    into v_left
    from public.game_participants participant
    where participant.game_id = p_game_id
      and participant.user_id <> v_game.impostor_id;

    v_share := v_game.prize / v_left;

    for v_player in
      select participant.user_id
      from public.game_participants participant
      where participant.game_id = p_game_id
        and participant.user_id <> v_game.impostor_id
      order by participant.user_id
    loop
      perform private.game_move(
        p_game_id, v_player.user_id, v_share, 'impostor_prize', 'impostor_payout'
      );
    end loop;

    -- Any indivisible remainder returns to the prize creator.
    if v_share * v_left < v_game.prize then
      perform private.game_move(
        p_game_id, v_game.creator_id,
        v_game.prize - v_share * v_left,
        'impostor_refund', 'impostor_remainder'
      );
    end if;
  else
    perform private.game_move(
      p_game_id, v_game.impostor_id, v_game.prize, 'impostor_prize', 'impostor_payout'
    );
  end if;

  update public.special_games
  set status = 'finished', resolved_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.close_impostor(uuid) from public;
grant execute on function public.close_impostor(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------

-- A single call for the Play screen: games the member is involved in, with the
-- invitation state, their own wager and role, and the participant count.
create or replace function public.get_my_games()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', game.id,
        'kind', game.kind,
        'title', game.title,
        'status', game.status,
        'prize', game.prize,
        'options', game.options,
        'closesAt', game.closes_at,
        'closedAt', game.closed_at,
        'winningOption', game.winning_option,
        'refunded', game.refunded,
        'isCreator', game.creator_id = v_user,
        'participants', (
          select count(*) from public.game_participants participant
          where participant.game_id = game.id
        ),
        'myInvite', (
          select invite.status from public.game_invitations invite
          where invite.game_id = game.id and invite.user_id = v_user
        ),
        'myRole', case
          when game.kind = 'impostor'
            and (select private.is_active_member()) then
            case when game.impostor_id = v_user then 'impostor' else 'member' end
        end,
        'myBet', (
          select jsonb_build_object(
            'option', bet.option_index,
            'stake', bet.stake
          )
          from public.game_bets bet
          where bet.game_id = game.id and bet.user_id = v_user
        ),
        'myVote', (
          select vote.target_id
          from public.game_votes vote
          where vote.game_id = game.id and vote.voter_id = v_user
        ),
        'impostorRevealed', game.status = 'finished'
      )
      order by game.created_at desc
    )
    from public.special_games game
    where game.creator_id = v_user
      or exists (
        select 1 from public.game_participants participant
        where participant.game_id = game.id and participant.user_id = v_user
      )
      or exists (
        select 1 from public.game_invitations invite
        where invite.game_id = game.id and invite.user_id = v_user
      )
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_my_games() from public;
grant execute on function public.get_my_games() to authenticated;

-- Roles and votes are secret until the game resolves.
create or replace function public.get_impostor_reveal(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id;

  if v_game.id is null or v_game.kind <> 'impostor' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) then
    raise exception 'Only participants can see the result' using errcode = '42501';
  end if;

  if v_game.status <> 'finished' then
    return jsonb_build_object('revealed', false);
  end if;

  return jsonb_build_object(
    'revealed', true,
    'impostorId', v_game.impostor_id,
    'votes', coalesce((
      select jsonb_agg(
        jsonb_build_object('voter', vote.voter_id, 'target', vote.target_id)
      )
      from public.game_votes vote
      where vote.game_id = p_game_id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(participant.user_id)
      from public.game_participants participant
      where participant.game_id = p_game_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_impostor_reveal(uuid) from public;
grant execute on function public.get_impostor_reveal(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.special_games enable row level security;
alter table public.game_invitations enable row level security;
alter table public.game_participants enable row level security;
alter table public.game_bets enable row level security;
alter table public.game_votes enable row level security;
alter table public.game_ledger_events enable row level security;

revoke all on table public.special_games from anon, authenticated;
revoke all on table public.game_invitations from anon, authenticated;
revoke all on table public.game_participants from anon, authenticated;
revoke all on table public.game_bets from anon, authenticated;
revoke all on table public.game_votes from anon, authenticated;
revoke all on table public.game_ledger_events from anon, authenticated;

grant select on table public.special_games to authenticated;
grant select on table public.game_invitations to authenticated;
grant select on table public.game_participants to authenticated;
grant select on table public.game_bets to authenticated;
grant select on table public.game_votes to authenticated;
grant select on table public.game_ledger_events to authenticated;

create policy special_games_select_member on public.special_games
  for select to authenticated
  using ((select private.is_active_member()));

-- The creator can see invitations to their own game as well as their own.
create policy game_invitations_select_own on public.game_invitations
  for select to authenticated
  using (
    (select private.is_active_member())
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.special_games game
        where game.id = game_id and game.creator_id = (select auth.uid())
      )
    )
  );

create policy game_participants_select_member on public.game_participants
  for select to authenticated
  using ((select private.is_active_member()));

create policy game_bets_select_own on public.game_bets
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );

create policy game_votes_select_own on public.game_votes
  for select to authenticated
  using (
    voter_id = (select auth.uid())
    and (select private.is_active_member())
  );

create policy game_ledger_events_select_own on public.game_ledger_events
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );
