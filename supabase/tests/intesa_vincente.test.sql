-- Intesa vincente: role-aware words, turn scoring, timeout and prize split (pgTAP).
-- Run with: supabase test db
--
-- The whole file runs in one transaction and rolls back.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, reauthentication_token
)
values
  ('71000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'intesa-creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('71000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'intesa-first@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('71000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'intesa-second@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('71000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'intesa-outsider@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null);

create or replace function public.test_intesa_claims(p_user_id uuid, p_email text)
returns void
language sql
as $$
  select set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', p_user_id,
      'email', p_email,
      'role', 'authenticated'
    )::text,
    true
  );
$$;

insert into public.profiles (id, display_name)
values
  ('71000000-0000-0000-0000-000000000001', 'Anna'),
  ('71000000-0000-0000-0000-000000000002', 'Bruno'),
  ('71000000-0000-0000-0000-000000000003', 'Carla');

insert into public.memberships (user_id, role, status)
values
  ('71000000-0000-0000-0000-000000000001', 'creator', 'active'),
  ('71000000-0000-0000-0000-000000000002', 'member', 'active'),
  ('71000000-0000-0000-0000-000000000003', 'member', 'active');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
)
on conflict (month_start) do nothing;

-- ---------------------------------------------------------------------------
-- Outsider denials
-- ---------------------------------------------------------------------------

select public.test_intesa_claims('71000000-0000-0000-0000-000000000004', 'intesa-outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.create_intesa_vincente('Partita segreta', 50)$$,
  '42501', null, 'an outsider cannot create a game'
);
select throws_ok(
  $$select public.get_my_intesa_state('00000000-0000-0000-0000-000000000099')$$,
  '42501', null, 'an outsider cannot read game state'
);
select throws_ok(
  $$select public.submit_intesa_result('00000000-0000-0000-0000-000000000099', 'correct')$$,
  '42501', null, 'an outsider cannot submit a result'
);
select throws_ok(
  $$select public.get_intesa_reveal('00000000-0000-0000-0000-000000000099')$$,
  '42501', null, 'an outsider cannot read a reveal'
);

reset role;

-- ---------------------------------------------------------------------------
-- Creation and the three-player minimum
-- ---------------------------------------------------------------------------

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.create_intesa_vincente('Premio fuori valore', 0)$$,
  '22023', null, 'the prize must be at least one Birra'
);
select throws_ok(
  $$select public.create_intesa_vincente('Premio troppo alto', 101)$$,
  '22023', null, 'the prize cannot exceed 100 Birre'
);

select lives_ok(
  $$select public.create_intesa_vincente('Intesa corta', 50,
      array['71000000-0000-0000-0000-000000000002'::uuid], true)$$,
  'a member creates a game with an invitee at creation time'
);
select throws_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa corta'), true)$$,
  '22023', null, 'a non-invitee cannot accept an invitation'
);

reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000002', 'intesa-first@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa corta'), true)$$,
  'the invitee accepts'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select throws_ok(
  $$select public.start_game((select id from public.special_games where title = 'Intesa corta'))$$,
  '55000', null, 'Intesa vincente refuses to start with fewer than three players'
);
select lives_ok(
  $$select public.cancel_game((select id from public.special_games where title = 'Intesa corta'))$$,
  'the creator cancels the short game'
);
reset role;

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'intesa_vincente_prize'),
  0,
  'cancelling before the end moves no Birre'
);

-- ---------------------------------------------------------------------------
-- A full three-player game
-- ---------------------------------------------------------------------------

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.create_intesa_vincente('Intesa QA', 50,
      array['71000000-0000-0000-0000-000000000002'::uuid,
            '71000000-0000-0000-0000-000000000003'::uuid], true)$$,
  'a three-player game is created'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000002', 'intesa-first@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa QA'), true)$$,
  'the first invitee accepts'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000003', 'intesa-second@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa QA'), true)$$,
  'the second invitee accepts'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.start_game((select id from public.special_games where title = 'Intesa QA'))$$,
  'the game starts with three players'
);
reset role;

select is(
  (select count(*)::int from public.game_intesa_rounds
    where game_id = (select id from public.special_games where title = 'Intesa QA')),
  3,
  'each player gets one turn'
);
select is(
  (select count(distinct word)::int from public.game_intesa_rounds
    where game_id = (select id from public.special_games where title = 'Intesa QA')),
  3,
  'each turn uses a distinct built-in word'
);

-- Fix the shuffled order so the assertions can drive each known guesser.
update public.game_intesa_rounds round
set guesser_id = case round.round_no
  when 1 then '71000000-0000-0000-0000-000000000001'::uuid
  when 2 then '71000000-0000-0000-0000-000000000002'::uuid
  else '71000000-0000-0000-0000-000000000003'::uuid
end
where round.game_id = (select id from public.special_games where title = 'Intesa QA');

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select is(
  public.get_my_intesa_state((select id from public.special_games where title = 'Intesa QA')) ->> 'word',
  null,
  'the current guesser cannot see the word'
);
select is(
  public.get_my_intesa_state((select id from public.special_games where title = 'Intesa QA')) ->> 'amIGuesser',
  'true',
  'the current player is marked as guesser'
);
select is(
  public.get_intesa_reveal((select id from public.special_games where title = 'Intesa QA')) ->> 'revealed',
  'false',
  'the reveal is closed while the game is active'
);
reset role;

-- Remember the private word as a session setting: the rounds table deliberately
-- has no client SELECT grant, so the expectation cannot be read as authenticated.
select set_config(
  'test.intesa_word',
  (select word from public.game_intesa_rounds
    where game_id = (select id from public.special_games where title = 'Intesa QA')
      and round_no = 1),
  true
);

select public.test_intesa_claims('71000000-0000-0000-0000-000000000002', 'intesa-first@example.com');
set local role authenticated;
select is(
  public.get_my_intesa_state((select id from public.special_games where title = 'Intesa QA')) ->> 'word',
  current_setting('test.intesa_word'),
  'a describer sees the current word'
);
select throws_ok(
  $$select public.submit_intesa_result(
      (select id from public.special_games where title = 'Intesa QA'), 'correct')$$,
  '42501', null, 'only the current guesser can record a result'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.submit_intesa_result(
      (select id from public.special_games where title = 'Intesa QA'), 'wrong')$$,
  'a wrong guess costs one point'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000002', 'intesa-first@example.com');
set local role authenticated;
select lives_ok(
  $$select public.submit_intesa_result(
      (select id from public.special_games where title = 'Intesa QA'), 'correct')$$,
  'a correct guess earns one point'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000003', 'intesa-second@example.com');
set local role authenticated;
select lives_ok(
  $$select public.submit_intesa_result(
      (select id from public.special_games where title = 'Intesa QA'), 'pass')$$,
  'a pass earns no point and finishes the last turn'
);
select throws_ok(
  $$select public.submit_intesa_result(
      (select id from public.special_games where title = 'Intesa QA'), 'correct')$$,
  '55000', null, 'a finished game cannot accept another result'
);
reset role;

select is(
  (select status from public.special_games where title = 'Intesa QA'),
  'finished'::public.game_status,
  'the game finishes when the last turn is resolved'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'intesa_vincente_prize'),
  50,
  'the sole top scorer receives the full prize'
);
select is(
  (select count(*)::int from public.game_ledger_events where kind = 'intesa_payout'),
  1,
  'the payout has one auditable ledger event'
);
select is(
  public.get_intesa_reveal((select id from public.special_games where title = 'Intesa QA')) ->> 'revealed',
  'true',
  'the reveal opens after the game finishes'
);
select is(
  (select count(*)::int from jsonb_array_elements(
      public.get_intesa_reveal((select id from public.special_games where title = 'Intesa QA')) -> 'winners')),
  1,
  'one winner is listed'
);

-- ---------------------------------------------------------------------------
-- Timeout is a pass, advanced by scheduled maintenance
-- ---------------------------------------------------------------------------

select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.create_intesa_vincente('Intesa tempo', 30,
      array['71000000-0000-0000-0000-000000000002'::uuid,
            '71000000-0000-0000-0000-000000000003'::uuid], true)$$,
  'a timeout game is created'
);
reset role;

select public.test_intesa_claims('71000000-0000-0000-0000-000000000002', 'intesa-first@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa tempo'), true)$$,
  'the first invitee accepts the timeout game'
);
reset role;
select public.test_intesa_claims('71000000-0000-0000-0000-000000000003', 'intesa-second@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Intesa tempo'), true)$$,
  'the second invitee accepts the timeout game'
);
reset role;
select public.test_intesa_claims('71000000-0000-0000-0000-000000000001', 'intesa-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.start_game((select id from public.special_games where title = 'Intesa tempo'))$$,
  'the timeout game starts'
);
reset role;

update public.game_intesa_rounds
set started_at = now() - interval '61 seconds',
    ends_at = now() - interval '1 second'
where game_id = (select id from public.special_games where title = 'Intesa tempo')
  and round_no = 1;

select lives_ok(
  $$select public.run_due_maintenance()$$,
  'maintenance expires the round without a button press'
);
select is(
  (select outcome from public.game_intesa_rounds
    where game_id = (select id from public.special_games where title = 'Intesa tempo') and round_no = 1),
  'timeout'::text,
  'the expired round is recorded as a pass'
);
select is(
  (select points from public.game_intesa_rounds
    where game_id = (select id from public.special_games where title = 'Intesa tempo') and round_no = 1),
  0,
  'a timeout changes no score'
);
select is(
  (select current_round from public.game_intesa_state
    where game_id = (select id from public.special_games where title = 'Intesa tempo')),
  2,
  'maintenance opens the next turn'
);

select finish();
rollback;
