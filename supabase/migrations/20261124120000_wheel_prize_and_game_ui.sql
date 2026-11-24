-- Wheel: the creator no longer funds the prize. It is minted to the winner,
-- capped at 100 Birre, and there is nothing to reserve or refund on cancel.
-- Creators can also opt out of being a player while invitations are open.

-- ---------------------------------------------------------------------------
-- Wheel prize is capped at 100 Birre (creator-funded games already are).
-- ---------------------------------------------------------------------------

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

  if p_prize is null or p_prize < 1 or p_prize > 100 then
    raise exception 'The prize must be between 1 and 100 Birre' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, prize)
  values ('wheel', v_user, v_title, p_prize)
  returning id into v_game_id;

  insert into public.game_participants (game_id, user_id)
  values (v_game_id, v_user);

  return v_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Creator participation can be toggled before the game starts.
-- ---------------------------------------------------------------------------

create or replace function public.set_creator_plays(p_game_id uuid, p_plays boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_creator uuid;
  v_status public.game_status;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if p_plays is null then
    raise exception 'A choice is required' using errcode = '22023';
  end if;

  select creator_id, status into v_creator, v_status
  from public.special_games
  where id = p_game_id
  for update;

  if v_creator is null or v_creator <> v_user then
    raise exception 'Only the creator can change their participation' using errcode = '42501';
  end if;
  if v_status <> 'inviting' then
    raise exception 'The game has already started' using errcode = '55000';
  end if;

  if p_plays then
    insert into public.game_participants (game_id, user_id)
    values (p_game_id, v_user)
    on conflict (game_id, user_id) do nothing;
  else
    delete from public.game_participants
    where game_id = p_game_id and user_id = v_user;
  end if;
end;
$$;

revoke all on function public.set_creator_plays(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_creator_plays(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- start_game: only creator-funded games (Impostor) reserve a prize.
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

  -- Wheel prizes are newly credited at the draw, so nothing is reserved here.
  if v_game.kind = 'impostor' then
    if private.game_balance(v_user) < v_game.prize then
      raise exception 'Not enough Birre for the prize' using errcode = '55000';
    end if;

    perform private.game_move(
      p_game_id, v_user, -v_game.prize,
      'impostor_reserve'::public.point_reason,
      'prize_reserve'
    );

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

-- ---------------------------------------------------------------------------
-- Cancelling a wheel refunds nothing because nothing was ever reserved.
-- ---------------------------------------------------------------------------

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

    delete from public.game_bets where game_id = p_game_id;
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

-- ---------------------------------------------------------------------------
-- Read model: creator participation, participant ids and wheel winner.
-- ---------------------------------------------------------------------------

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
        'participantIds', coalesce((
          select jsonb_agg(participant.user_id order by participant.user_id)
          from public.game_participants participant
          where participant.game_id = game.id
        ), '[]'::jsonb),
        'creatorPlays', exists (
          select 1 from public.game_participants participant
          where participant.game_id = game.id and participant.user_id = v_user
        ),
        'winnerId', (
          select event.user_id
          from public.game_ledger_events event
          where event.game_id = game.id and event.kind = 'wheel_payout'
          order by event.created_at
          limit 1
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
