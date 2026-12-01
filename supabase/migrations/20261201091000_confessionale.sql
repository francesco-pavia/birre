-- Birre Calde — Confessionale degli Ubriachi.
--
-- Any active member can publish an anonymous confession at any time. Every
-- confession is its own game: all other active members get exactly one guess
-- and the server answers immediately without disclosing the author. A correct
-- guess credits 25 newly created Birre; a wrong guess reveals nothing, ever.
-- Confessions close seven days after publication (or earlier if the author
-- closes them) and are hidden from everyone once the author is no longer an
-- active member.
--
-- The author id never reaches a client: confession_games has no SELECT grant,
-- neither table is published to Realtime, and get_my_games() includes the
-- author id only for the author and for members who guessed correctly.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.confession_games (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  text text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null,
  closed_at timestamptz,
  constraint confession_games_text check (char_length(btrim(text)) between 3 and 500),
  constraint confession_games_window check (closes_at > created_at),
  constraint confession_games_closed_at check (
    (status = 'open' and closed_at is null)
    or (status = 'closed' and closed_at is not null)
  )
);

create index confession_games_status_closes_idx
  on public.confession_games (status, closes_at);

create table public.confession_guesses (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.confession_games (id) on delete cascade,
  guesser_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  is_correct boolean not null,
  created_at timestamptz not null default now(),
  unique (game_id, guesser_id),
  constraint confession_guesses_no_self check (guesser_id <> target_id)
);

-- ---------------------------------------------------------------------------
-- Creation
-- ---------------------------------------------------------------------------

create or replace function public.create_confession(p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_text text := btrim(coalesce(p_text, ''));
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_text) < 3 or char_length(v_text) > 500 then
    raise exception 'Confession must be between 3 and 500 characters' using errcode = '22023';
  end if;

  insert into public.confession_games (author_id, text, closes_at)
  values (v_user, v_text, now() + interval '7 days')
  returning id into v_game_id;

  -- Italian copy only; the author is excluded and never named.
  perform private.notify_active_members(
    'games',
    'Nuova confessione anonima',
    'Qualcuno del gruppo ha pubblicato una confessione: prova a indovinare chi è.',
    '/play/partite',
    'confession:' || v_game_id::text,
    v_user
  );

  return v_game_id;
end;
$$;

revoke all on function public.create_confession(text) from public;
grant execute on function public.create_confession(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Guessing: one attempt, immediate answer, no author leak on a wrong guess
-- ---------------------------------------------------------------------------

create or replace function public.submit_confession_guess(
  p_game_id uuid,
  p_target uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.confession_games%rowtype;
  v_correct boolean;
  v_guess_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.* into v_game
  from public.confession_games game
  where game.id = p_game_id
  for update;

  if not found then
    raise exception 'Confession not found' using errcode = '22023';
  end if;

  -- The stored deadline is authoritative even if Cron has not swept yet.
  if v_game.status <> 'open' or now() >= v_game.closes_at then
    raise exception 'Confession closed' using errcode = '22023';
  end if;

  if v_game.author_id = v_user then
    raise exception 'The author cannot guess' using errcode = '22023';
  end if;

  if p_target is null
     or p_target = v_user
     or not private.is_active_member_profile(p_target) then
    raise exception 'Invalid target' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.confession_guesses guess
    where guess.game_id = p_game_id and guess.guesser_id = v_user
  ) then
    raise exception 'Already guessed' using errcode = '22023';
  end if;

  v_correct := (p_target = v_game.author_id);

  insert into public.confession_guesses (game_id, guesser_id, target_id, is_correct)
  values (p_game_id, v_user, p_target, v_correct)
  returning id into v_guess_id;

  if v_correct then
    -- Keyed by the guess row, so a retry can never pay twice.
    perform private.record_point(
      v_user, 25, 'confessionale_prize', v_guess_id, 'confessionale_guess', null, null
    );
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'authorId', case when v_correct then v_game.author_id else null end
  );
end;
$$;

revoke all on function public.submit_confession_guess(uuid, uuid) from public;
grant execute on function public.submit_confession_guess(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Early close by the author
-- ---------------------------------------------------------------------------

create or replace function public.close_confession(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.confession_games%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.* into v_game
  from public.confession_games game
  where game.id = p_game_id
  for update;

  if not found then
    raise exception 'Confession not found' using errcode = '22023';
  end if;

  if v_game.author_id <> v_user then
    raise exception 'Only the author can close' using errcode = '42501';
  end if;

  if v_game.status <> 'open' then
    raise exception 'Confession closed' using errcode = '22023';
  end if;

  update public.confession_games
  set status = 'closed', closed_at = now()
  where id = p_game_id;
end;
$$;

revoke all on function public.close_confession(uuid) from public;
grant execute on function public.close_confession(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Seven-day expiry, swept by Cron
-- ---------------------------------------------------------------------------

create or replace function private.sweep_expired_confessions()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.confession_games game
  set status = 'closed', closed_at = now()
  where game.status = 'open' and game.closes_at <= now();
end;
$$;

revoke all on function private.sweep_expired_confessions() from public, anon, authenticated;
grant execute on function private.sweep_expired_confessions() to service_role;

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

  -- Anonymous confessions close seven days after publication.
  perform private.sweep_expired_confessions();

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
-- Read model: append confessions to get_my_games(), revealing the author only
-- to the author and to members who guessed correctly.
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
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', confession.id,
        'kind', 'confessionale',
        'title', 'Confessione anonima',
        'status', case when confession.status = 'closed' then 'finished' else 'active' end,
        'prize', 25,
        'options', '[]'::jsonb,
        'closesAt', confession.closes_at,
        'closedAt', confession.closed_at,
        'winningOption', null,
        'refunded', false,
        'isCreator', confession.author_id = v_user,
        'participants', 0,
        'participantIds', '[]'::jsonb,
        'creatorPlays', false,
        'winnerId', null,
        'myInvite', null,
        'myRole', null,
        'myBet', null,
        'myNet', coalesce((
          select sum(transaction.amount)::integer
          from public.point_transactions transaction
          where transaction.user_id = v_user
            and transaction.source_id in (
              select guess.id from public.confession_guesses guess
              where guess.game_id = confession.id and guess.guesser_id = v_user
            )
        ), 0),
        'myVote', null,
        'impostorRevealed', false,
        'myAssignment', null,
        'myGuess', (
          select guess.target_id from public.confession_guesses guess
          where guess.game_id = confession.id and guess.guesser_id = v_user
        ),
        'santaRegistered', 0,
        'santaAssignmentsReady', true,
        'confessionText', confession.text,
        'confessionGuessCorrect', coalesce((
          select guess.is_correct from public.confession_guesses guess
          where guess.game_id = confession.id and guess.guesser_id = v_user
        ), false),
        'confessionAuthorId', case
          when confession.author_id = v_user
            or exists (
              select 1 from public.confession_guesses guess
              where guess.game_id = confession.id
                and guess.guesser_id = v_user
                and guess.is_correct
            )
          then confession.author_id else null
        end,
        'confessionWinners', coalesce((
          select jsonb_agg(guess.guesser_id order by guess.guesser_id)
          from public.confession_guesses guess
          where guess.game_id = confession.id and guess.is_correct
        ), '[]'::jsonb),
        'confessionAttempts', (
          select count(*) from public.confession_guesses guess
          where guess.game_id = confession.id
        )
      )
      order by confession.created_at desc
    )
    from public.confession_games confession
    where (select private.is_active_member())
      and private.is_active_member_profile(confession.author_id)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security and live refresh
-- ---------------------------------------------------------------------------

alter table public.confession_games enable row level security;
alter table public.confession_guesses enable row level security;

-- No grant at all on confession_games: author_id must never be readable by a
-- client, through PostgREST or Realtime. Reads go through get_my_games() only.
revoke all on table public.confession_games from anon, authenticated;
revoke all on table public.confession_guesses from anon, authenticated;

grant select on table public.confession_guesses to authenticated;

create policy confession_guesses_select_own on public.confession_guesses
  for select to authenticated
  using (
    guesser_id = (select auth.uid())
    and (select private.is_active_member())
  );

-- Private rows: the tick only signals a refresh, it carries no game data.
create trigger group_activity_confession_games
  after insert or update or delete on public.confession_games
  for each row execute function private.touch_group_activity();

create trigger group_activity_confession_guesses
  after insert or update or delete on public.confession_guesses
  for each row execute function private.touch_group_activity();
