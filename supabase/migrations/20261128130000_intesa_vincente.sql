-- Birre Calde — Intesa vincente
--
-- A party game for three or more players, with no teams. Each player guesses
-- once: the server shuffles the turn order and picks a distinct built-in word
-- for every turn. The other players describe the word outside the app; only the
-- guesser's button is authoritative (+1 correct, -1 wrong, 0 pass or timeout).
-- The 60-second window and every transition are owned by the database. Tied top
-- scorers split a newly credited prize, with any remainder to the earliest
-- winner, so cancellation and admin voiding move no Birre.

-- The word bank is fixed by product decision: no member-submitted words.
create table public.intesa_words (
  id bigint generated always as identity primary key,
  word text not null unique,
  constraint intesa_words_not_blank check (char_length(btrim(word)) between 2 and 80)
);

insert into public.intesa_words (word) values
  ('Ombrello'), ('Caffè'), ('Bicicletta'), ('Cane'), ('Pizza'), ('Montagna'),
  ('Sole'), ('Chiave'), ('Specchio'), ('Trenino'), ('Birra'), ('Salsiccia'),
  ('Gatto'), ('Finestra'), ('Libro'), ('Tasca'), ('Cappello'), ('Scarpa'),
  ('Ponte'), ('Isola'), ('Nuvola'), ('Luna'), ('Stella'), ('Mare'),
  ('Bottega'), ('Forno'), ('Campanile'), ('Panchina'), ('Semaforo'), ('Valigia'),
  ('Radiatore'), ('Cucchiaino'), ('Pentola'), ('Frigorifero'), ('Ascensore'),
  ('Scala'), ('Giardino'), ('Bosco'), ('Fiore'), ('Api'), ('Cavallo'),
  ('Gallina'), ('Pesce'), ('Rana'), ('Elefante'), ('Pinguino'), ('Delfino'),
  ('Aereo'), ('Treno'), ('Autobus'), ('Barca'), ('Motocicletta'), ('Caramella'),
  ('Cioccolato'), ('Biscotto'), ('Mela'), ('Limone'), ('Uva'), ('Pane'),
  ('Riso'), ('Zucchero'), ('Sale'), ('Pepe'), ('Miele'), ('Latte');

-- ---------------------------------------------------------------------------
-- Per-game state and rounds
-- ---------------------------------------------------------------------------

create table public.game_intesa_state (
  game_id uuid primary key references public.special_games (id) on delete cascade,
  current_round integer not null default 1 check (current_round > 0),
  state_version integer not null default 0,
  finished boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.game_intesa_rounds (
  game_id uuid not null references public.special_games (id) on delete cascade,
  round_no integer not null check (round_no > 0),
  guesser_id uuid not null references auth.users (id) on delete cascade,
  word text not null,
  started_at timestamptz,
  ends_at timestamptz,
  outcome text check (outcome in ('correct', 'wrong', 'pass', 'timeout')),
  points integer not null default 0,
  resolved_at timestamptz,
  primary key (game_id, round_no),
  constraint game_intesa_rounds_window check (
    (started_at is null and ends_at is null)
    or (started_at is not null and ends_at = started_at + interval '60 seconds')
  ),
  constraint game_intesa_rounds_result check (
    (outcome is null and points = 0 and resolved_at is null)
    or (outcome is not null and resolved_at is not null)
  )
);

alter table public.special_games
  add constraint special_games_intesa_prize
  check (kind <> 'intesa_vincente' or prize is null or prize <= 100);

-- ---------------------------------------------------------------------------
-- Shared transition helper
-- ---------------------------------------------------------------------------

-- Resolves the current turn and either opens the next one or finishes the game
-- and pays the winners. Called by the guesser's button and by Cron on timeout.
create or replace function private.advance_intesa_round(
  p_game_id uuid,
  p_outcome text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state public.game_intesa_state%rowtype;
  v_current integer;
  v_total integer;
  v_top integer;
  v_winners integer;
  v_share integer;
  v_prize integer;
  v_first uuid;
  v_player record;
begin
  select state.* into v_state
  from public.game_intesa_state state
  where state.game_id = p_game_id
  for update;

  if not found or v_state.finished then
    return;
  end if;

  v_current := v_state.current_round;

  update public.game_intesa_rounds round
  set outcome = p_outcome,
      points = case p_outcome when 'correct' then 1 when 'wrong' then -1 else 0 end,
      resolved_at = now()
  where round.game_id = p_game_id
    and round.round_no = v_current
    and round.resolved_at is null;

  if not found then
    return;
  end if;

  select count(*)::integer into v_total
  from public.game_intesa_rounds round
  where round.game_id = p_game_id;

  if v_current < v_total then
    update public.game_intesa_state state
    set current_round = v_current + 1,
        state_version = state.state_version + 1,
        updated_at = now()
    where state.game_id = p_game_id;

    update public.game_intesa_rounds round
    set started_at = now(),
        ends_at = now() + interval '60 seconds'
    where round.game_id = p_game_id
      and round.round_no = v_current + 1;
  else
    select max(scores.points)::integer into v_top
    from (
      select coalesce(sum(round.points), 0)::integer as points
      from public.game_intesa_rounds round
      where round.game_id = p_game_id
      group by round.guesser_id
    ) scores;

    select count(*)::integer into v_winners
    from (
      select coalesce(sum(round.points), 0)::integer as points
      from public.game_intesa_rounds round
      where round.game_id = p_game_id
      group by round.guesser_id
    ) scores
    where scores.points = v_top;

    select game.prize into v_prize
    from public.special_games game
    where game.id = p_game_id;

    v_share := v_prize / v_winners;

    for v_player in
      select round.guesser_id
      from public.game_intesa_rounds round
      where round.game_id = p_game_id
      group by round.guesser_id
      having coalesce(sum(round.points), 0)::integer = v_top
      order by round.guesser_id
    loop
      perform private.game_move(
        p_game_id, v_player.guesser_id, v_share,
        'intesa_vincente_prize'::public.point_reason, 'intesa_payout'
      );
    end loop;

    if v_share * v_winners < v_prize then
      select round.guesser_id into v_first
      from public.game_intesa_rounds round
      where round.game_id = p_game_id
      group by round.guesser_id
      having coalesce(sum(round.points), 0)::integer = v_top
      order by round.guesser_id
      limit 1;

      perform private.game_move(
        p_game_id, v_first, v_prize - v_share * v_winners,
        'intesa_vincente_prize'::public.point_reason, 'intesa_remainder'
      );
    end if;

    update public.game_intesa_state state
    set finished = true,
        state_version = state.state_version + 1,
        updated_at = now()
    where state.game_id = p_game_id;

    update public.special_games game
    set status = 'finished', resolved_at = now()
    where game.id = p_game_id and game.status = 'active';
  end if;
end;
$$;

revoke all on function private.advance_intesa_round(uuid, text) from public;
grant execute on function private.advance_intesa_round(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Creation
-- ---------------------------------------------------------------------------

create or replace function public.create_intesa_vincente(
  p_title text,
  p_prize integer,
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

  if p_prize is null or p_prize < 1 or p_prize > 100 then
    raise exception 'The prize must be between 1 and 100 Birre' using errcode = '22023';
  end if;

  -- The prize is newly credited to the winner at the end, never reserved.
  insert into public.special_games (kind, creator_id, title, prize)
  values ('intesa_vincente', v_user, v_title, p_prize)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;

revoke all on function public.create_intesa_vincente(text, integer, uuid[], boolean) from public;
grant execute on function public.create_intesa_vincente(text, integer, uuid[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Starting: shuffle the guesser order and the words in one transaction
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

  if v_game.kind = 'intesa_vincente' and v_count < 3 then
    raise exception 'Intesa vincente needs at least three participants'
      using errcode = '55000';
  end if;

  if v_game.kind not in ('impostor', 'intesa_vincente') and v_count < 2 then
    raise exception 'The game needs at least two participants'
      using errcode = '55000';
  end if;

  if v_game.kind = 'intesa_vincente' then
    insert into public.game_intesa_state (game_id, current_round, state_version, finished)
    values (p_game_id, 1, 0, false);

    insert into public.game_intesa_rounds (
      game_id, round_no, guesser_id, word, started_at, ends_at
    )
    select p_game_id, turns.round_no::integer, turns.user_id, words.word,
           case when turns.round_no = 1 then now() end,
           case when turns.round_no = 1 then now() + interval '60 seconds' end
    from (
      select participant.user_id, row_number() over (order by random()) as round_no
      from public.game_participants participant
      where participant.game_id = p_game_id
    ) turns
    join (
      select intesa_word.word, row_number() over (order by random()) as round_no
      from public.intesa_words intesa_word
    ) words on words.round_no = turns.round_no;
  elsif v_game.kind = 'impostor' then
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

  if v_game.kind = 'intesa_vincente' then
    update public.special_games
    set status = 'active'
    where id = p_game_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The guesser's button
-- ---------------------------------------------------------------------------

create or replace function public.submit_intesa_result(
  p_game_id uuid,
  p_outcome text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_current integer;
  v_guesser uuid;
  v_ends_at timestamptz;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id;

  if v_game.id is null or v_game.kind <> 'intesa_vincente' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  if p_outcome not in ('correct', 'wrong', 'pass') then
    raise exception 'Invalid outcome' using errcode = '22023';
  end if;

  select state.current_round into v_current
  from public.game_intesa_state state
  where state.game_id = p_game_id;

  if v_current is null then
    raise exception 'The game is not active' using errcode = '55000';
  end if;

  select round.guesser_id, round.ends_at
  into v_guesser, v_ends_at
  from public.game_intesa_rounds round
  where round.game_id = p_game_id and round.round_no = v_current;

  if v_guesser <> v_user then
    raise exception 'Only the current guesser can record the result'
      using errcode = '42501';
  end if;

  if v_ends_at is null or now() >= v_ends_at then
    raise exception 'Il tempo è scaduto' using errcode = '55000';
  end if;

  perform private.advance_intesa_round(p_game_id, p_outcome);
end;
$$;

revoke all on function public.submit_intesa_result(uuid, text) from public;
grant execute on function public.submit_intesa_result(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Role-aware state and post-game reveal
-- ---------------------------------------------------------------------------

create or replace function public.get_my_intesa_state(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
  v_state public.game_intesa_state%rowtype;
  v_round public.game_intesa_rounds%rowtype;
  v_plays boolean;
  v_word text;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id;

  if v_game.id is null or v_game.kind <> 'intesa_vincente' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  select exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) into v_plays;

  if not v_plays and v_game.creator_id <> v_user then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  select state.* into v_state
  from public.game_intesa_state state
  where state.game_id = p_game_id;

  if not found then
    return jsonb_build_object(
      'status', v_game.status,
      'phase', 'waiting',
      'currentRound', 0,
      'totalRounds', 0,
      'roundEndsAt', null,
      'word', null,
      'guesserId', null,
      'amIGuesser', false,
      'myScore', 0,
      'scores', '{}'::jsonb
    );
  end if;

  select round.*
  into v_round
  from public.game_intesa_rounds round
  where round.game_id = p_game_id and round.round_no = v_state.current_round;

  -- The word is visible only to the describers of the live round, never to the
  -- guesser, to an opted-out creator, or in a finished game.
  if v_game.status = 'active' and v_plays and v_round.round_no is not null then
    if v_round.guesser_id <> v_user and v_round.resolved_at is null then
      v_word := v_round.word;
    end if;
  end if;

  return jsonb_build_object(
    'status', v_game.status,
    'phase', case when v_game.status = 'active' then 'playing' else 'waiting' end,
    'currentRound', v_state.current_round,
    'totalRounds', (select count(*) from public.game_intesa_rounds round where round.game_id = p_game_id),
    'roundEndsAt', case when v_game.status = 'active' then v_round.ends_at end,
    'word', v_word,
    'guesserId', v_round.guesser_id,
    'amIGuesser', v_round.guesser_id = v_user and v_game.status = 'active',
    'myScore', coalesce((
      select sum(round.points)::integer
      from public.game_intesa_rounds round
      where round.game_id = p_game_id and round.guesser_id = v_user
    ), 0),
    'scores', coalesce((
      select jsonb_object_agg(scores.guesser_id, scores.points)
      from (
        select round.guesser_id, coalesce(sum(round.points), 0)::integer as points
        from public.game_intesa_rounds round
        where round.game_id = p_game_id
        group by round.guesser_id
      ) scores
    ), '{}'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_intesa_state(uuid) from public;
grant execute on function public.get_my_intesa_state(uuid) to authenticated;

create or replace function public.get_intesa_reveal(p_game_id uuid)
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

  if v_game.id is null or v_game.kind <> 'intesa_vincente' then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.game_participants participant
    where participant.game_id = p_game_id and participant.user_id = v_user
  ) and v_game.creator_id <> v_user then
    raise exception 'Game not found' using errcode = '22023';
  end if;

  if v_game.status <> 'finished' then
    return jsonb_build_object('revealed', false);
  end if;

  return jsonb_build_object(
    'revealed', true,
    'prize', v_game.prize,
    'rounds', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'round', round.round_no,
          'word', round.word,
          'guesser', round.guesser_id,
          'outcome', round.outcome,
          'points', round.points
        )
        order by round.round_no
      )
      from public.game_intesa_rounds round
      where round.game_id = p_game_id
    ), '[]'::jsonb),
    'scores', coalesce((
      select jsonb_object_agg(scores.guesser_id, scores.points)
      from (
        select round.guesser_id, coalesce(sum(round.points), 0)::integer as points
        from public.game_intesa_rounds round
        where round.game_id = p_game_id
        group by round.guesser_id
      ) scores
    ), '{}'::jsonb),
    'winners', coalesce((
      select jsonb_agg(event.user_id order by event.user_id)
      from public.game_ledger_events event
      where event.game_id = p_game_id and event.kind = 'intesa_payout'
    ), '[]'::jsonb),
    'payouts', coalesce((
      select jsonb_object_agg(payouts.user_id, payouts.amount)
      from (
        select event.user_id, sum(transaction.amount)::integer as amount
        from public.game_ledger_events event
        join public.point_transactions transaction on transaction.source_id = event.id
        where event.game_id = p_game_id
          and event.kind in ('intesa_payout', 'intesa_remainder')
        group by event.user_id
      ) payouts
    ), '{}'::jsonb)
  );
end;
$$;

revoke all on function public.get_intesa_reveal(uuid) from public;
grant execute on function public.get_intesa_reveal(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Cron: a round with no button press is a pass
-- ---------------------------------------------------------------------------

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
  -- Time-based rows are created here so their notifications are not delayed
  -- until a member happens to open the app. Both helpers are idempotent.
  perform private.ensure_season(private.current_season_month());
  perform private.ensure_team_week(now());
  perform private.notify_due_daily_activity();

  -- Game invitations older than 24 hours and bets without an outcome.
  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  -- Intesa vincente: expire the live 60-second window and open the next turn.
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

  -- Daily activities whose window has ended. The next activity is still drawn
  -- lazily on page load, because drawing needs a member session.
  perform private.close_due_daily_activities();

  -- Team weeks ending at Monday 00:00 Zurich.
  for v_week_id in
    select week.id
    from public.team_weeks week
    where week.status = 'open'
      and week.ends_at <= now()
    order by week.starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;

  -- Seasons ending at the last day of the month.
  for v_month in
    select season.month_start
    from public.seasons season
    where season.status = 'active'
      and season.month_end < private.current_zurich_date()
    order by season.month_start
  loop
    perform private.close_season(v_month, now());
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security and Realtime
-- ---------------------------------------------------------------------------

alter table public.intesa_words enable row level security;
alter table public.game_intesa_state enable row level security;
alter table public.game_intesa_rounds enable row level security;

revoke all on table public.intesa_words from anon, authenticated;
revoke all on table public.game_intesa_state from anon, authenticated;
revoke all on table public.game_intesa_rounds from anon, authenticated;

-- Only the non-secret state row is readable by clients; words and per-turn
-- results stay behind the role-aware functions above.
grant select on table public.game_intesa_state to authenticated;

create policy game_intesa_state_select_member on public.game_intesa_state
  for select to authenticated
  using ((select private.is_active_member()));

alter publication supabase_realtime add table public.game_intesa_state;
