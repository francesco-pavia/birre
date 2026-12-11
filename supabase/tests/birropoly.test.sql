-- Birropoly: configuration, server-authoritative actions, team mode and rewards (pgTAP).
-- Run with: supabase test db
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
    json_build_object('sub', p_user_id, 'email', p_email, 'role', 'authenticated')::text,
    true
  );
$$;

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
)
on conflict (month_start) do nothing;

-- ---------------------------------------------------------------------------
-- Configuration
-- ---------------------------------------------------------------------------

select is((select count(*)::int from public.birropoly_spaces), 40, 'the board has 40 spaces');
select is((select count(*)::int from public.birropoly_spaces where kind = 'property'), 22, '22 properties');
select is((select count(*)::int from public.birropoly_spaces where kind = 'birrificio'), 4, '4 Birrifici');
select is((select count(*)::int from public.birropoly_spaces where kind = 'servizio'), 2, '2 Servizi');
select is((select count(*)::int from public.birropoly_spaces where kind = 'cassa'), 3, '3 Cassa Comune spaces');
select is((select count(*)::int from public.birropoly_spaces where kind = 'serata'), 3, '3 Serata Imprevista spaces');
select is((select count(*)::int from public.birropoly_groups), 8, 'eight colour groups');
select is((select count(*)::int from public.birropoly_cards where deck = 'serata'), 16, '16 Serata cards');
select is((select count(*)::int from public.birropoly_cards where deck = 'cassa'), 16, '16 Cassa cards');
select is(
  (select count(*)::int from public.birropoly_cards where effect->>'kind' = 'jail_card'),
  2,
  'both decks include an escape card for the Centro di Disintossicazione'
);

-- Hidden deck order and idempotency keys are not readable by clients.
reset role;
select ok(
  not exists (
    select 1 from information_schema.role_table_grants
    where grantee = 'authenticated' and table_name = 'birropoly_game_cards'
  ),
  'clients cannot read the shuffled deck order'
);
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.birropoly_create('Partita', 'individual', array['22222222-2222-2222-2222-222222222222'::uuid])$$,
  '42501', null, 'an outsider cannot create a Birropoly match'
);
select throws_ok(
  $$select public.birropoly_list_my_games()$$,
  '42501', null, 'an outsider cannot list matches'
);

reset role;

-- ---------------------------------------------------------------------------
-- Lobby, start and dice
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.birropoly_create('Partita', 'individual', array[]::uuid[])$$,
  '22023', null, 'a match needs at least one other player'
);

select lives_ok(
  $$select public.birropoly_create('Birropoly di prova', 'individual',
      array['22222222-2222-2222-2222-222222222222'::uuid],
      true, 100, 90, 30, 1500)$$,
  'a member creates an individual match'
);

-- Keep the id in a helper table so it can be reused after role changes.
create temporary table test_games (kind text, id uuid);
insert into test_games
select 'individual', id from public.special_games where kind = 'birropoly';

select throws_ok(
  $$select public.birropoly_start((select id from test_games where kind = 'individual'))$$,
  '55000', null, 'the host cannot start with pending invitations'
);

reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite((select id from test_games where kind = 'individual'), true)$$,
  'the invited member accepts'
);
reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_start((select id from test_games where kind = 'individual'))$$,
  'the host starts the match'
);

select is(
  (select phase from public.birropoly_games where game_id = (select id from test_games where kind = 'individual')),
  'active'::public.birropoly_phase,
  'the game enters the active phase'
);
select is(
  (select count(*)::int from public.birropoly_players
    where game_id = (select id from test_games where kind = 'individual') and balance = 1500),
  2,
  'each player starts with 1500 Salsicce'
);
select is(
  (select count(*)::int from public.birropoly_properties
    where game_id = (select id from test_games where kind = 'individual')),
  28,
  'all purchasable spaces start unowned'
);
reset role;
select is(
  (select count(*)::int from public.birropoly_game_cards
    where game_id = (select id from test_games where kind = 'individual')),
  32,
  'both decks are shuffled into the game'
);
set local role authenticated;

reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birropoly_roll((select id from test_games where kind = 'individual'), 'aaaaaaaa-roll-1')$$,
  '42501', null, 'a player who is not on turn cannot roll'
);
reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.birropoly_roll((select id from test_games where kind = 'individual'), 'aaaaaaaa-roll-2')$$,
  'the active player rolls the dice'
);
select is(
  (select count(*)::int from public.birropoly_dice_rolls
    where game_id = (select id from test_games where kind = 'individual')),
  1,
  'the roll is recorded server-side'
);
select throws_ok(
  $$select public.birropoly_roll((select id from test_games where kind = 'individual'), 'aaaaaaaa-roll-2')$$,
  '23505', null, 'a repeated idempotency key is rejected'
);

-- ---------------------------------------------------------------------------
-- Purchase, rent and rent calculation
-- ---------------------------------------------------------------------------

reset role;
-- The recorded dice roll may land on a tax or an opponent's property, so set a
-- known balance before asserting the exact purchase debit and conversion.
update public.birropoly_players
set balance = 1500
where game_id = (select id from test_games where kind = 'individual')
  and user_id = '11111111-1111-1111-1111-111111111111';
update public.birropoly_games
set phase = 'awaiting_purchase', pending_space = 1, turn_user_id = '11111111-1111-1111-1111-111111111111'
where game_id = (select id from test_games where kind = 'individual');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.birropoly_buy((select id from test_games where kind = 'individual'), 'aaaaaaaa-buy-1')$$,
  'the active player buys the offered property'
);
select is(
  (select owner_user_id from public.birropoly_properties
    where game_id = (select id from test_games where kind = 'individual') and space_index = 1),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'the buyer owns the property'
);
select is(
  (select balance from public.birropoly_players
    where game_id = (select id from test_games where kind = 'individual')
      and user_id = '11111111-1111-1111-1111-111111111111'),
  1440::bigint,
  'the purchase debits 60 Salsicce'
);
select throws_ok(
  $$select public.birropoly_buy((select id from test_games where kind = 'individual'), 'aaaaaaaa-buy-2')$$,
  '55000', null, 'the same property cannot be bought twice'
);

reset role;
update public.birropoly_properties
set owner_user_id = '11111111-1111-1111-1111-111111111111'
where game_id = (select id from test_games where kind = 'individual') and space_index = 3;
select ok(
  (select private.birropoly_group_complete(
    (select id from test_games where kind = 'individual'), 'brown',
    '11111111-1111-1111-1111-111111111111'::uuid, null)),
  'completing the brown group is detected'
);
select is(
  (select private.birropoly_rent((select id from test_games where kind = 'individual'), 1, 7)),
  8,
  'a complete colour group doubles base rent'
);
update public.birropoly_properties
set tavoli = 2
where game_id = (select id from test_games where kind = 'individual') and space_index = 1;
select is(
  (select private.birropoly_rent((select id from test_games where kind = 'individual'), 1, 7)),
  34,
  'Tavoli increase rent from the structured rent table'
);

-- ---------------------------------------------------------------------------
-- Bankruptcy and conversion
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_declare_bankruptcy(
      (select id from test_games where kind = 'individual'), 'aaaaaaaa-bank-1',
      '11111111-1111-1111-1111-111111111111'::uuid)$$,
  'a player can declare bankruptcy'
);
reset role;

select is(
  (select phase from public.birropoly_games where game_id = (select id from test_games where kind = 'individual')),
  'finished'::public.birropoly_phase,
  'the last solvent player wins and finishes the game'
);
select is(
  (select count(*)::int from public.birropoly_rewards
    where game_id = (select id from test_games where kind = 'individual')),
  1,
  'only the winner receives a conversion'
);
select is(
  (select count(*)::int from public.birropoly_rewards
    where game_id = (select id from test_games where kind = 'individual')
      and user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'the loser receives nothing'
);
select is(
  (select birre_awarded from public.birropoly_rewards
    where game_id = (select id from test_games where kind = 'individual')),
  15,
  'the winner converts final total wealth into whole Birre'
);
select is(
  (select amount from public.point_transactions
    where source_id = (select source_id from public.birropoly_rewards
      where game_id = (select id from test_games where kind = 'individual'))),
  15,
  'the conversion is recorded in the Birre ledger'
);

select lives_ok($$select public.run_due_maintenance()$$, 'maintenance runs after the match');
select is(
  (select count(*)::int from public.point_transactions
    where source_id in (select source_id from public.birropoly_rewards
      where game_id = (select id from test_games where kind = 'individual'))),
  1,
  'reward conversion is idempotent across maintenance runs'
);

-- ---------------------------------------------------------------------------
-- Team mode: shared capital, voting, building approval
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_create('Birropoly a squadre', 'teams',
      array['22222222-2222-2222-2222-222222222222'::uuid,
            '33333333-3333-3333-3333-333333333333'::uuid],
      true, 100, 90, 30, 1500)$$,
  'a team match can be created'
);
insert into test_games
select 'teams', id from public.special_games where kind = 'birropoly' and title = 'Birropoly a squadre';

select lives_ok(
  $$select public.birropoly_set_team((select id from test_games where kind = 'teams'),
      '11111111-1111-1111-1111-111111111111'::uuid, 'birre')$$,
  'the host assigns a player to Birre'
);
select lives_ok(
  $$select public.birropoly_set_team((select id from test_games where kind = 'teams'),
      '22222222-2222-2222-2222-222222222222'::uuid, 'salsicce')$$,
  'the host assigns a player to Salsicce'
);
select lives_ok(
  $$select public.birropoly_set_team((select id from test_games where kind = 'teams'),
      '33333333-3333-3333-3333-333333333333'::uuid, 'salsicce')$$,
  'the host assigns the third player to Salsicce'
);

reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite((select id from test_games where kind = 'teams'), true)$$,
  'second player accepts'
);
reset role;
select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite((select id from test_games where kind = 'teams'), true)$$,
  'third player accepts'
);
reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_start((select id from test_games where kind = 'teams'))$$,
  'the team match starts'
);
select is(
  (select balance from public.birropoly_teams
    where game_id = (select id from test_games where kind = 'teams') and team = 'birre'),
  1500::bigint,
  'Birre starts with 1500 Salsicce for one member'
);
select is(
  (select balance from public.birropoly_teams
    where game_id = (select id from test_games where kind = 'teams') and team = 'salsicce'),
  3000::bigint,
  'Salsicce starts with 1500 Salsicce per member'
);

-- Building requires a completed group and majority approval.
reset role;
update public.birropoly_properties
set owner_team = 'birre'
where game_id = (select id from test_games where kind = 'teams') and space_index in (1, 3);
update public.birropoly_games
set turn_user_id = '11111111-1111-1111-1111-111111111111', phase = 'active'
where game_id = (select id from test_games where kind = 'teams');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birropoly_build((select id from test_games where kind = 'teams'), 1, 'approv-x-1', 'aaaaaaaa-build-1')$$,
  '42501', null, 'a team build without approval is rejected'
);
select lives_ok(
  $$select public.birropoly_approve_action((select id from test_games where kind = 'teams'), 'approv-x-1', true, 'aaaaaaaa-appr-1')$$,
  'a team member approves the build'
);
select lives_ok(
  $$select public.birropoly_build((select id from test_games where kind = 'teams'), 1, 'approv-x-1', 'aaaaaaaa-build-2')$$,
  'the active player builds after approval'
);
select is(
  (select tavoli from public.birropoly_properties
    where game_id = (select id from test_games where kind = 'teams') and space_index = 1),
  1,
  'a Tavolo is constructed'
);

-- ---------------------------------------------------------------------------
-- Game management: pause/resume, early conclude and cancel
-- ---------------------------------------------------------------------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_create('QA gestione', 'individual',
      array['22222222-2222-2222-2222-222222222222'::uuid], true, 100, 90, 30, 1500)$$,
  'a management test match is created'
);
insert into test_games
select 'manage', id from public.special_games where kind = 'birropoly' and title = 'QA gestione';

reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite((select id from test_games where kind = 'manage'), true)$$,
  'the invitee accepts the management test match'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_start((select id from test_games where kind = 'manage'))$$,
  'the management test match starts'
);

reset role;
update public.birropoly_games
set phase = 'awaiting_purchase', pending_space = 1,
    turn_user_id = '11111111-1111-1111-1111-111111111111'
where game_id = (select id from test_games where kind = 'manage');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_pause((select id from test_games where kind = 'manage'), 'aaaaaaaa-pause-1')$$,
  'the host pauses the match'
);
select is(
  (select pre_pause_phase from public.birropoly_games
    where game_id = (select id from test_games where kind = 'manage')),
  'awaiting_purchase'::public.birropoly_phase,
  'the phase before the pause is stored'
);
select lives_ok(
  $$select public.birropoly_resume((select id from test_games where kind = 'manage'), 'aaaaaaaa-resume-1')$$,
  'the host resumes the match'
);
select is(
  (select phase from public.birropoly_games
    where game_id = (select id from test_games where kind = 'manage')),
  'awaiting_purchase'::public.birropoly_phase,
  'resume restores the pending purchase phase'
);
select is(
  (select pending_space from public.birropoly_games
    where game_id = (select id from test_games where kind = 'manage')),
  1,
  'the pending property survives the pause'
);

reset role;
update public.birropoly_players
set balance = case when user_id = '11111111-1111-1111-1111-111111111111' then 1000 else 2000 end
where game_id = (select id from test_games where kind = 'manage');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_conclude((select id from test_games where kind = 'manage'), 'aaaaaaaa-conclude-1')$$,
  'the host concludes the match early'
);
select is(
  (select winner_user_id from public.birropoly_games
    where game_id = (select id from test_games where kind = 'manage')),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'the wealthiest solvent player wins an early conclusion'
);
select is(
  (select phase from public.birropoly_games
    where game_id = (select id from test_games where kind = 'manage')),
  'finished'::public.birropoly_phase,
  'an early conclusion finishes the match'
);

-- Wealth includes properties and buildings, not just liquid Salsicce.
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_create('QA ricchezza', 'individual',
      array['22222222-2222-2222-2222-222222222222'::uuid], true, 100, 90, 30, 1500)$$,
  'a wealth test match is created'
);
insert into test_games
select 'wealth', id from public.special_games where kind = 'birropoly' and title = 'QA ricchezza';
reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.respond_game_invite((select id from test_games where kind = 'wealth'), true)$$,
  'the invitee accepts the wealth test match'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_start((select id from test_games where kind = 'wealth'))$$,
  'the wealth test match starts'
);
reset role;
update public.birropoly_players
set balance = 1000
where game_id = (select id from test_games where kind = 'wealth');
update public.birropoly_properties
set owner_user_id = '11111111-1111-1111-1111-111111111111', tavoli = 2
where game_id = (select id from test_games where kind = 'wealth') and space_index = 1;
select is(
  (select private.birropoly_player_wealth(
    (select id from test_games where kind = 'wealth'),
    '11111111-1111-1111-1111-111111111111'::uuid)),
  1080::bigint,
  'wealth includes property mortgage value and Tavolo resale value'
);
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_conclude((select id from test_games where kind = 'wealth'), 'aaaaaaaa-conclude-2')$$,
  'the wealth test match is concluded early'
);
select is(
  (select winner_user_id from public.birropoly_games
    where game_id = (select id from test_games where kind = 'wealth')),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'the player with more total wealth wins the early conclusion'
);

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birropoly_create('QA annullata', 'individual',
      array['33333333-3333-3333-3333-333333333333'::uuid], true, 100, 90, 30, 1500)$$,
  'a cancellation test match is created'
);
insert into test_games
select 'cancel', id from public.special_games where kind = 'birropoly' and title = 'QA annullata';
select lives_ok(
  $$select public.cancel_game((select id from test_games where kind = 'cancel'))$$,
  'the creator cancels the match'
);
select is(
  (select status from public.special_games where id = (select id from test_games where kind = 'cancel')),
  'cancelled'::public.game_status,
  'the shared game status is cancelled'
);
select is(
  (select phase from public.birropoly_games where game_id = (select id from test_games where kind = 'cancel')),
  'cancelled'::public.birropoly_phase,
  'the Birropoly phase is cancelled too'
);

select * from finish();
rollback;
