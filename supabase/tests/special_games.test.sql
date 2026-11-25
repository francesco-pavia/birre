-- Special games: invitations, escrow, bets, wheel, impostor, and refunds (pgTAP).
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
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member2@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'outsider@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null);

create or replace function public.test_claims(p_user_id uuid, p_email text)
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
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla'),
  ('44444444-4444-4444-4444-444444444444', 'Dario');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active'),
  ('44444444-4444-4444-4444-444444444444', 'admin', 'active');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
);

insert into public.point_transactions (user_id, amount, reason, note)
select user_id, 1000, 'correction', 'Dotazione iniziale'
from (values
  ('11111111-1111-1111-1111-111111111111'::uuid),
  ('22222222-2222-2222-2222-222222222222'::uuid),
  ('33333333-3333-3333-3333-333333333333'::uuid),
  ('44444444-4444-4444-4444-444444444444'::uuid)
) as members(user_id);

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.create_bet('Sfida', array['A', 'B'], now() + interval '1 day')$$,
  '42501', null, 'an outsider cannot create a bet'
);

select throws_ok(
  $$select public.get_my_games()$$,
  '42501', null, 'an outsider cannot list games'
);

select throws_ok(
  $$select public.void_game(gen_random_uuid())$$,
  '42501', null, 'an outsider cannot void a game'
);

reset role;

-- ---------------------------------------------------------------------------
-- Bet creation, invitations, and start gating
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_bet('Quanto costa la cena?', array['Meno di 20', 'Oltre 20'], now() + interval '2 days')$$,
  'a member can create a bet'
);

select throws_ok(
  $$select public.create_bet('Sfida', array['A'], now() + interval '1 day')$$,
  '22023', null, 'a bet needs at least two options'
);

select throws_ok(
  $$select public.create_bet('Sfida', array['A', 'B'], now() + interval '8 days')$$,
  '22023', null, 'a bet cannot close more than seven days out'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'bet'),
                                 '22222222-2222-2222-2222-222222222222')$$,
  'the creator can invite a member'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'bet'),
                                 '33333333-3333-3333-3333-333333333333')$$,
  'the creator can invite a second member'
);

select throws_ok(
  $$select public.start_game((select id from public.special_games where kind = 'bet'))$$,
  '55000', null, 'a game cannot start while invitations are pending'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (public.get_my_games() -> 0 ->> 'myInvite'),
  'pending',
  'an invitee sees the pending invitation'
);

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'bet'), true)$$,
  'an invitee can accept'
);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'bet'), false)$$,
  'an invitee can decline'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.remove_game_invite((select id from public.special_games where kind = 'bet'),
                                     '33333333-3333-3333-3333-333333333333')$$,
  'the creator can remove a declined invitation'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'bet'),
                                 '44444444-4444-4444-4444-444444444444')$$,
  'the creator can replace a declined invite'
);

reset role;

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'bet'), true)$$,
  'the replacement invitee accepts'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where kind = 'bet'))$$,
  'the bet starts once every invitation is resolved'
);

-- ---------------------------------------------------------------------------
-- Bets and escrow
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.place_bet((select id from public.special_games where kind = 'bet'), 0, 10)$$,
  'the creator can bet on their own bet'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'),
  990,
  'the creator stake is deducted from their balance'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.place_bet((select id from public.special_games where kind = 'bet'), 0, 100)$$,
  'a participant can place a bet'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'),
  900,
  'the stake is deducted from the bettor balance'
);

select lives_ok(
  $$select public.place_bet((select id from public.special_games where kind = 'bet'), 1, 200)$$,
  'a participant can change their bet'
);

select is(
  (select count(*)::int from public.game_bets
    where game_id = (select id from public.special_games where kind = 'bet')
      and user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'only one active bet per member exists'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'),
  800,
  'changing the stake only moves the difference'
);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select throws_ok(
  $$select public.place_bet((select id from public.special_games where kind = 'bet'), 1, 10)$$,
  '42501', null, 'a non-participant cannot bet'
);

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.place_bet((select id from public.special_games where kind = 'bet'), 1, 100)$$,
  'a second participant can bet'
);

select is(
  (select coalesce(stake, 0)::int from public.get_bet_odds(
      (select id from public.special_games where kind = 'bet')
   ) where option_index = 1),
  300,
  'odds reflect the current pooled stakes'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.close_bet((select id from public.special_games where kind = 'bet'))$$,
  '55000', null, 'a bet cannot close before its deadline'
);

reset role;

update public.special_games
set closes_at = now() - interval '1 hour'
where kind = 'bet';

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.close_bet((select id from public.special_games where kind = 'bet'))$$,
  'the creator can close the bet at the deadline'
);

select lives_ok(
  $$select public.record_bet_outcome((select id from public.special_games where kind = 'bet'), 1, false)$$,
  'the creator records the winning option'
);

reset role;

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'bet_payout'),
  310,
  'the whole pool is paid to winning bettors'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'bet_payout'),
  207,
  'the earliest winning bettor also receives the indivisible remainder'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'),
  1007,
  'a winning bettor gets the stake back plus winnings'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'),
  990,
  'the creator who bet on the losing option keeps only the stake deduction'
);

select is(
  (select status from public.special_games where kind = 'bet'),
  'finished',
  'the bet is finished after resolution'
);

select is(
  (select count(*)::int from public.game_bets
    where game_id = (select id from public.special_games where kind = 'bet')),
  0,
  'resolved stakes are removed from the active pool'
);

-- ---------------------------------------------------------------------------
-- Auto-refund after 24 hours without an outcome
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_bet('Scommessa dimenticata', array['Sì', 'No'], now() + interval '2 days')$$,
  'a second bet can be created'
);

reset role;

update public.special_games
set closes_at = now() - interval '2 days',
    status = 'closed',
    closed_at = now() - interval '2 days'
where id = (select id from public.special_games where title = 'Scommessa dimenticata');

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok($$select public.sweep_games()$$, 'the sweep runs on page load');

reset role;

select is(
  (select status from public.special_games where title = 'Scommessa dimenticata'),
  'finished',
  'an overdue bet is finished automatically'
);

select is(
  (select refunded from public.special_games where title = 'Scommessa dimenticata'),
  true,
  'an overdue bet is marked refunded'
);

-- ---------------------------------------------------------------------------
-- Wheel
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_wheel('Chi paga il caffè?', 50,
      array['22222222-2222-2222-2222-222222222222'::uuid], true)$$,
  'a member can create a wheel with invitees'
);

select is(
  (select count(*)::int from public.game_invitations invite
   where invite.game_id = (select id from public.special_games where kind = 'wheel')
     and invite.user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'the invitee is invited during creation'
);

select throws_ok(
  $$select public.create_wheel('Ruota troppo ricca', 101)$$,
  '22023', null,
  'a wheel prize cannot exceed 100 Birre'
);

select lives_ok(
  $$select public.set_creator_plays(
      (select id from public.special_games where kind = 'wheel'), false)$$,
  'the creator can opt out of playing'
);

select is(
  (select count(*)::int from public.game_participants
   where game_id = (select id from public.special_games where kind = 'wheel')
     and user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'the creator is no longer a participant'
);

select lives_ok(
  $$select public.set_creator_plays(
      (select id from public.special_games where kind = 'wheel'), true)$$,
  'the creator can join again before the draw'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'wheel'), true)$$,
  'the wheel invitee accepts'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where kind = 'wheel'))$$,
  'the wheel starts with two participants'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and reason = 'wheel_reserve'),
  0,
  'the creator does not fund the wheel prize'
);

select lives_ok(
  $$select public.draw_wheel((select id from public.special_games where kind = 'wheel'))$$,
  'the creator can draw the wheel'
);

reset role;

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions where reason = 'wheel_prize'),
  50,
  'the wheel prize is paid once'
);

select is(
  (select count(*)::int from public.game_participants
    where game_id = (select id from public.special_games where kind = 'wheel')),
  2,
  'the participant list is locked at the draw'
);

-- ---------------------------------------------------------------------------
-- Impostor
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_impostor('Chi è l’impostore?', 100)$$,
  'a member can create an Impostor game'
);

select throws_ok(
  $$select public.create_impostor('Posta eccessiva', 101)$$,
  '22023', null, 'the Impostor prize is capped at 100'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'impostor'),
                                 '22222222-2222-2222-2222-222222222222')$$,
  'first player invited'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'impostor'),
                                 '33333333-3333-3333-3333-333333333333')$$,
  'second player invited'
);

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where kind = 'impostor'),
                                 '44444444-4444-4444-4444-444444444444')$$,
  'third player invited'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.start_game((select id from public.special_games where kind = 'impostor'))$$,
  '55000', null, 'Impostor cannot start before invitations are resolved'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'impostor'), true)$$,
  'first player accepts'
);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'impostor'), true)$$,
  'second player accepts'
);

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where kind = 'impostor'), true)$$,
  'third player accepts'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where kind = 'impostor'))$$,
  'Impostor starts with four participants'
);

select ok(
  (select impostor_id is not null from public.special_games where kind = 'impostor'),
  'one impostor is assigned'
);

select is(
  (public.get_impostor_reveal(
    (select id from public.special_games where kind = 'impostor')) ->> 'revealed'),
  'false',
  'roles and votes stay hidden while the game is active'
);

select throws_ok(
  $$select public.close_impostor((select id from public.special_games where kind = 'impostor'))$$,
  '55000', null, 'the vote cannot close without valid votes'
);

-- Every non-impostor votes for the impostor, so the group wins.
select lives_ok(
  $$select public.cast_impostor_vote(
      (select id from public.special_games where kind = 'impostor'),
      (select impostor_id from public.special_games where kind = 'impostor'))$$,
  'the creator votes for the impostor'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.cast_impostor_vote(
      (select id from public.special_games where kind = 'impostor'),
      (select impostor_id from public.special_games where kind = 'impostor'))$$,
  'another player votes for the impostor'
);

reset role;

reset role;

-- Force the remaining non-impostor votes as the database owner, then close.
insert into public.game_votes (game_id, voter_id, target_id)
select game.id, participant.user_id, game.impostor_id
from public.special_games game
join public.game_participants participant on participant.game_id = game.id
where game.kind = 'impostor'
  and participant.user_id <> game.impostor_id
on conflict (game_id, voter_id) do nothing;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.close_impostor((select id from public.special_games where kind = 'impostor'))$$,
  'the creator closes the vote'
);

select is(
  (public.get_impostor_reveal(
    (select id from public.special_games where kind = 'impostor')) ->> 'revealed'),
  'true',
  'roles and votes are revealed after the game resolves'
);

reset role;

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'impostor_prize'),
  99,
  'the non-impostors share 99 of the 100 Birre'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'impostor_refund'),
  1,
  'the indivisible remainder returns to the creator'
);

-- ---------------------------------------------------------------------------
-- Cancellation and administrative void
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok($$select public.create_wheel('Annullata', 30)$$, 'a wheel can be created');

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.invite_to_game((select id from public.special_games where title = 'Annullata'),
                                 '33333333-3333-3333-3333-333333333333')$$,
  'the creator invites a member to the wheel'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.respond_game_invite((select id from public.special_games where title = 'Annullata'), true)$$,
  'invitee accepts'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.start_game((select id from public.special_games where title = 'Annullata'))$$,
  'the wheel starts'
);

select lives_ok(
  $$select public.cancel_game((select id from public.special_games where title = 'Annullata'))$$,
  'the creator can cancel before resolution'
);

reset role;

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'wheel_refund'),
  0,
  'cancelling a wheel refunds nothing because nothing was reserved'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.void_game((select id from public.special_games where kind = 'impostor'))$$,
  '42501', null, 'a member cannot void a game'
);

reset role;

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_started_games()),
  0,
  'an Administrator can list started games'
);

select throws_ok(
  $$select public.void_game((select id from public.special_games where kind = 'impostor'))$$,
  '55000', null, 'a finished game cannot be voided'
);

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_bet('Molte opzioni',
      array['1','2','3','4','5','6','7','8','9','10','11','12'], now() + interval '2 days')$$,
  'a bet can have up to twelve options'
);

select throws_ok(
  $$select public.create_bet('Troppe opzioni',
      array['1','2','3','4','5','6','7','8','9','10','11','12','13'], now() + interval '2 days')$$,
  '22023', null, 'a bet cannot have more than twelve options'
);

reset role;

select * from finish();
rollback;
