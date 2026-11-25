-- Birre Calde — Secret Santa (Babbo Natale segreto)
--
-- The draw happens outside the app, so each participant privately registers the
-- recipient drawnames.com assigned to them. The server checks that the entries
-- form a valid one-to-one derangement, keeps every entry owner-visible until the
-- reveal, and compares secret guesses to the stored assignments only when the
-- creator explicitly ends the game. Each correct guesser receives 50 newly
-- credited Birre through the auditable ledger; nothing is reserved up front.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.game_santa_assignments (
  game_id uuid not null references public.special_games (id) on delete cascade,
  giver_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, giver_id),
  constraint game_santa_assignments_no_self check (giver_id <> recipient_id)
);

create trigger game_santa_assignments_set_updated_at
  before update on public.game_santa_assignments
  for each row execute function private.set_updated_at();

create table public.game_santa_guesses (
  game_id uuid not null references public.special_games (id) on delete cascade,
  guesser_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, guesser_id),
  constraint game_santa_guesses_no_self check (guesser_id <> target_id)
);

create trigger game_santa_guesses_set_updated_at
  before update on public.game_santa_guesses
  for each row execute function private.set_updated_at();

-- A complete registration is a permutation of the participants with no giver
-- assigned to themselves. Recipients are validated as participants on write.
create or replace function private.santa_assignments_valid(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.game_santa_assignments assignment
      where assignment.game_id = p_game_id)
    = (select count(*) from public.game_participants participant
      where participant.game_id = p_game_id)
    and not exists (
      select 1
      from public.game_participants participant
      where participant.game_id = p_game_id
        and (
          select count(*) from public.game_santa_assignments assignment
          where assignment.game_id = p_game_id
            and assignment.recipient_id = participant.user_id
        ) <> 1
    );
$$;

revoke all on function private.santa_assignments_valid(uuid) from public;
grant execute on function private.santa_assignments_valid(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Creation
-- ---------------------------------------------------------------------------

create or replace function public.create_secret_santa(
  p_title text,
  p_invitees uuid[] default '{}'::uuid[],
  p_creator_plays boolean default true
)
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

  -- The prize is a fixed 50 new Birre per correct guesser, set by product
  -- decision. It is stored for display only and never debited or reserved.
  insert into public.special_games (kind, creator_id, title, prize)
  values ('secret_santa', v_user, v_title, 50)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;

revoke all on function public.create_secret_santa(text, uuid[], boolean) from public;
grant execute on function public.create_secret_santa(text, uuid[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Registration and guessing
-- ---------------------------------------------------------------------------

create or replace function public.register_santa_assignment(
  p_game_id uuid,
  p_recipient uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_registered integer;
  v_players integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.kind <> 'secret_santa' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) then
    raise exception 'Only participants can register a recipient' using errcode = '42501';
  end if;

  if p_recipient is null or p_recipient = v_user or not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = p_recipient
  ) then
    raise exception 'The recipient must be another participant' using errcode = '22023';
  end if;

  select count(*)::integer into v_registered
  from public.game_santa_assignments assignment
  where assignment.game_id = p_game_id;

  select count(*)::integer into v_players
  from public.game_participants participant
  where participant.game_id = p_game_id;

  -- Entries can be corrected until everyone has registered. Once the draw is
  -- complete it is locked, so changing it cannot rewrite an in-flight guess.
  if v_registered >= v_players then
    raise exception 'The assignments are locked' using errcode = '55000';
  end if;

  insert into public.game_santa_assignments (game_id, giver_id, recipient_id)
  values (p_game_id, v_user, p_recipient)
  on conflict (game_id, giver_id) do update
  set recipient_id = excluded.recipient_id, updated_at = now();

  if (
    select count(*) from public.game_santa_assignments assignment
    where assignment.game_id = p_game_id
  ) = v_players and not private.santa_assignments_valid(p_game_id) then
    raise exception 'The assignments must form a valid one-to-one draw'
      using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.register_santa_assignment(uuid, uuid) from public;
grant execute on function public.register_santa_assignment(uuid, uuid) to authenticated;

create or replace function public.place_santa_guess(
  p_game_id uuid,
  p_target uuid
)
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
  where game.id = p_game_id;

  if v_game.id is null or v_game.kind <> 'secret_santa' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) then
    raise exception 'Only participants can guess' using errcode = '42501';
  end if;

  if not private.santa_assignments_valid(p_game_id) then
    raise exception 'The assignments are not complete' using errcode = '55000';
  end if;

  if p_target is null or p_target = v_user or not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = p_target
  ) then
    raise exception 'The guess must be another participant' using errcode = '22023';
  end if;

  insert into public.game_santa_guesses (game_id, guesser_id, target_id)
  values (p_game_id, v_user, p_target)
  on conflict (game_id, guesser_id) do update
  set target_id = excluded.target_id, updated_at = now();
end;
$$;

revoke all on function public.place_santa_guess(uuid, uuid) from public;
grant execute on function public.place_santa_guess(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Close, pay out, and reveal
-- ---------------------------------------------------------------------------

create or replace function public.close_secret_santa(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_winner record;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.kind <> 'secret_santa' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.creator_id <> v_user then
    raise exception 'Only the creator can end the game' using errcode = '42501';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  if not private.santa_assignments_valid(p_game_id) then
    raise exception 'The assignments are not complete' using errcode = '55000';
  end if;

  -- A guess is correct when the guessed Santa is the giver assigned to the
  -- guesser. Every payout is a distinct ledger event, so a retried close cannot
  -- pay twice because the status guard above rejects a second run.
  for v_winner in
    select guess.guesser_id
    from public.game_santa_guesses guess
    join public.game_santa_assignments assignment
      on assignment.game_id = guess.game_id
      and assignment.recipient_id = guess.guesser_id
    where guess.game_id = p_game_id
      and assignment.giver_id = guess.target_id
    order by guess.guesser_id
  loop
    perform private.game_move(
      p_game_id, v_winner.guesser_id, 50,
      'secret_santa_prize'::public.point_reason, 'secret_santa_payout'
    );
  end loop;

  update public.special_games
  set status = 'finished', resolved_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.close_secret_santa(uuid) from public;
grant execute on function public.close_secret_santa(uuid) to authenticated;

create or replace function public.get_santa_reveal(p_game_id uuid)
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

  if v_game.id is null or v_game.kind <> 'secret_santa' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.creator_id <> v_user and not exists (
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
    'prize', 50,
    'assignments', coalesce((
      select jsonb_agg(
        jsonb_build_object('giver', assignment.giver_id, 'recipient', assignment.recipient_id)
        order by assignment.giver_id
      )
      from public.game_santa_assignments assignment
      where assignment.game_id = p_game_id
    ), '[]'::jsonb),
    'guesses', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'guesser', guess.guesser_id,
          'target', guess.target_id,
          'correct', exists (
            select 1 from public.game_santa_assignments assignment
            where assignment.game_id = guess.game_id
              and assignment.recipient_id = guess.guesser_id
              and assignment.giver_id = guess.target_id
          )
        )
        order by guess.guesser_id
      )
      from public.game_santa_guesses guess
      where guess.game_id = p_game_id
    ), '[]'::jsonb),
    'winners', coalesce((
      select jsonb_agg(event.user_id order by event.user_id)
      from public.game_ledger_events event
      where event.game_id = p_game_id and event.kind = 'secret_santa_payout'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_santa_reveal(uuid) from public;
grant execute on function public.get_santa_reveal(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Read model: expose the viewer's private entry and the registration progress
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
        'myNet', coalesce((
          select sum(transaction.amount)::integer
          from public.point_transactions transaction
          where transaction.user_id = v_user
            and transaction.source_id in (
              select event.id
              from public.game_ledger_events event
              where event.game_id = game.id and event.user_id = v_user
            )
        ), 0),
        'myVote', (
          select vote.target_id
          from public.game_votes vote
          where vote.game_id = game.id and vote.voter_id = v_user
        ),
        'impostorRevealed', game.status = 'finished',
        'myAssignment', (
          select assignment.recipient_id
          from public.game_santa_assignments assignment
          where assignment.game_id = game.id and assignment.giver_id = v_user
        ),
        'myGuess', (
          select guess.target_id
          from public.game_santa_guesses guess
          where guess.game_id = game.id and guess.guesser_id = v_user
        ),
        'santaRegistered', (
          select count(*) from public.game_santa_assignments assignment
          where assignment.game_id = game.id
        ),
        'santaAssignmentsReady', case
          when game.kind = 'secret_santa' then private.santa_assignments_valid(game.id)
          else true
        end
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

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.game_santa_assignments enable row level security;
alter table public.game_santa_guesses enable row level security;

revoke all on table public.game_santa_assignments from anon, authenticated;
revoke all on table public.game_santa_guesses from anon, authenticated;

grant select on table public.game_santa_assignments to authenticated;
grant select on table public.game_santa_guesses to authenticated;

-- Each player sees only their own hidden assignment and guess. The reveal RPC
-- is the only place where the full mapping becomes visible, and only after the
-- creator has ended the game.
create policy game_santa_assignments_select_own on public.game_santa_assignments
  for select to authenticated
  using (
    giver_id = (select auth.uid())
    and (select private.is_active_member())
  );

create policy game_santa_guesses_select_own on public.game_santa_guesses
  for select to authenticated
  using (
    guesser_id = (select auth.uid())
    and (select private.is_active_member())
  );
