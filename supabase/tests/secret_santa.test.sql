-- Secret Santa: private assignments, secret guesses, payouts and reveal (pgTAP).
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
  ('61111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'santa-creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('62222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'santa-member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('63333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'santa-member2@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('64444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'santa-admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('65555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'santa-outsider@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null);

create or replace function public.test_santa_claims(p_user_id uuid, p_email text)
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
  ('61111111-1111-1111-1111-111111111111', 'Anna'),
  ('62222222-2222-2222-2222-222222222222', 'Bruno'),
  ('63333333-3333-3333-3333-333333333333', 'Carla'),
  ('64444444-4444-4444-4444-444444444444', 'Dario');

insert into public.memberships (user_id, role, status)
values
  ('61111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('62222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('63333333-3333-3333-3333-333333333333', 'member', 'active'),
  ('64444444-4444-4444-4444-444444444444', 'admin', 'active');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
)
on conflict (month_start) do nothing;

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_santa_claims('65555555-5555-5555-5555-555555555555', 'santa-outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.create_secret_santa('Regalo segreto')$$,
  '42501', null, 'an outsider cannot create a Secret Santa game'
);

reset role;

-- ---------------------------------------------------------------------------
-- Creation and invitations
-- ---------------------------------------------------------------------------

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_secret_santa('Natale 2026',
      array['62222222-2222-2222-2222-222222222222'::uuid,
            '63333333-3333-3333-3333-333333333333'::uuid], true)$$,
  'a member creates a game with invitees at creation time'
);

select is(
  (select prize from public.special_games where title = 'Natale 2026'),
  50,
  'the fixed prize is 50 Birre per correct guesser'
);

select is(
  (select count(*)::int from public.game_invitations invite
     join public.special_games game on game.id = invite.game_id
   where game.title = 'Natale 2026' and invite.status = 'pending'),
  2,
  'both invitees receive a pending invitation'
);

reset role;

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Natale 2026'), true)$$,
  'Bruno accepts'
);

select public.test_santa_claims('63333333-3333-3333-3333-333333333333', 'santa-member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Natale 2026'), true)$$,
  'Carla accepts'
);

reset role;

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where title = 'Natale 2026'))$$,
  'the game starts once every invitee has accepted'
);

select throws_ok(
  $$select public.place_santa_guess(
      (select id from public.special_games where title = 'Natale 2026'),
      '62222222-2222-2222-2222-222222222222')$$,
  '55000', null, 'guessing is blocked until registrations are complete'
);

select throws_ok(
  $$select public.close_secret_santa(
      (select id from public.special_games where title = 'Natale 2026'))$$,
  '55000', null, 'the game cannot end before registrations are complete'
);

-- ---------------------------------------------------------------------------
-- Private registration: Anna -> Bruno, Bruno -> Carla, Carla -> Anna
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '62222222-2222-2222-2222-222222222222')$$,
  'Anna registers Bruno as her recipient'
);

select throws_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '61111111-1111-1111-1111-111111111111')$$,
  '22023', null, 'a player cannot be their own recipient'
);

select throws_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '65555555-5555-5555-5555-555555555555')$$,
  '22023', null, 'the recipient must be a participant'
);

reset role;

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '63333333-3333-3333-3333-333333333333')$$,
  'Bruno registers Carla as his recipient'
);

select public.test_santa_claims('63333333-3333-3333-3333-333333333333', 'santa-member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '61111111-1111-1111-1111-111111111111')$$,
  'Carla registers Anna as her recipient'
);

reset role;

select ok(
  private.santa_assignments_valid((select id from public.special_games where title = 'Natale 2026')),
  'a complete registration forms a valid one-to-one draw'
);

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.game_santa_assignments assignment
     join public.special_games game on game.id = assignment.game_id
   where game.title = 'Natale 2026'),
  1,
  'a player can only read their own hidden assignment'
);

reset role;

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.register_santa_assignment(
      (select id from public.special_games where title = 'Natale 2026'),
      '63333333-3333-3333-3333-333333333333')$$,
  '55000', null, 'the draw is locked once everyone has registered'
);

select throws_ok(
  $$select public.place_santa_guess(
      (select id from public.special_games where title = 'Natale 2026'),
      '61111111-1111-1111-1111-111111111111')$$,
  '22023', null, 'a player cannot guess themselves'
);

select is(
  public.get_santa_reveal((select id from public.special_games where title = 'Natale 2026')) ->> 'revealed',
  'false',
  'the reveal stays closed while the game is active'
);

-- Anna's Santa is Carla, Bruno's is Anna, Carla's is Bruno.
select lives_ok(
  $$select public.place_santa_guess(
      (select id from public.special_games where title = 'Natale 2026'),
      '63333333-3333-3333-3333-333333333333')$$,
  'Anna guesses correctly'
);

reset role;

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.place_santa_guess(
      (select id from public.special_games where title = 'Natale 2026'),
      '61111111-1111-1111-1111-111111111111')$$,
  'Bruno guesses correctly'
);

select public.test_santa_claims('63333333-3333-3333-3333-333333333333', 'santa-member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.place_santa_guess(
      (select id from public.special_games where title = 'Natale 2026'),
      '61111111-1111-1111-1111-111111111111')$$,
  'Carla guesses incorrectly'
);

reset role;

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.close_secret_santa(
      (select id from public.special_games where title = 'Natale 2026'))$$,
  '42501', null, 'only the creator can end the game'
);

reset role;

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.close_secret_santa(
      (select id from public.special_games where title = 'Natale 2026'))$$,
  'the creator ends the game and reveals the result'
);

select throws_ok(
  $$select public.close_secret_santa(
      (select id from public.special_games where title = 'Natale 2026'))$$,
  '55000', null, 'ending the game twice cannot pay twice'
);

select is(
  public.get_santa_reveal((select id from public.special_games where title = 'Natale 2026')) ->> 'revealed',
  'true',
  'the reveal opens only after the creator ends the game'
);

select is(
  (select count(*)::int from jsonb_array_elements(
      public.get_santa_reveal((select id from public.special_games where title = 'Natale 2026')) -> 'winners')),
  2,
  'two correct guessers are listed as winners'
);

reset role;

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'secret_santa_prize'),
  100,
  'each correct guesser receives exactly 50 new Birre'
);

select is(
  (select count(*)::int from public.game_ledger_events where kind = 'secret_santa_payout'),
  2,
  'each payout has its own auditable ledger event'
);

-- ---------------------------------------------------------------------------
-- Cancellation moves no Birre
-- ---------------------------------------------------------------------------

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_secret_santa('Partita annullata',
      array['62222222-2222-2222-2222-222222222222'::uuid], true)$$,
  'a two-player game can be created'
);

reset role;

select public.test_santa_claims('62222222-2222-2222-2222-222222222222', 'santa-member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite(
      (select id from public.special_games where title = 'Partita annullata'), true)$$,
  'the second player accepts'
);

reset role;

select public.test_santa_claims('61111111-1111-1111-1111-111111111111', 'santa-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where title = 'Partita annullata'))$$,
  'a two-player game starts'
);

select lives_ok(
  $$select public.cancel_game((select id from public.special_games where title = 'Partita annullata'))$$,
  'the creator cancels before the reveal'
);

reset role;

select is(
  (select status::text from public.special_games where title = 'Partita annullata'),
  'cancelled',
  'the cancelled game is marked as cancelled'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'secret_santa_prize'),
  100,
  'cancelling a game pays nobody'
);

select finish();
rollback;
