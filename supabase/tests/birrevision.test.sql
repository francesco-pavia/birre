-- Birrevision: rooms, deadlines, idempotent transitions, deterministic host
-- election, answer secrecy, winner rewards and the daily cap (pgTAP).
-- Run with: supabase test db — the whole file runs in one transaction.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- Fixtures ------------------------------------------------------------------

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
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user_id, 'email', p_email, 'role', 'authenticated')::text, true);
$$;

insert into public.profiles (id, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla');

insert into public.memberships (user_id, role, status) values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active');

insert into public.seasons (month_start, month_end, status) values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
) on conflict (month_start) do nothing;

-- Ids are captured here because RLS hides a room from members who have not
-- joined it yet, which is exactly what we want to verify.
create temporary table test_games (label text, id uuid, code text);
grant select on test_games to authenticated;

-- Catalogue and grants -------------------------------------------------------

select is((select count(*)::int from public.birrevision_categories), 10,
  'ten Italian music categories are seeded');
select is((select count(*)::int from public.birrevision_songs), 12,
  'the dev catalogue has twelve original clips');

select ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee = 'authenticated' and table_name = 'birrevision_songs'
), 'clients cannot read the song table with its hidden answers');
select ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee = 'authenticated' and table_name = 'birrevision_answers'
), 'clients cannot read guesses directly');
select ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee = 'authenticated' and table_name = 'birrevision_rewards'
), 'clients cannot read reward rows');
select ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee = 'authenticated' and table_name = 'birrevision_round_events'
), 'clients cannot read transition idempotency keys');

select ok(private.birrevision_normalize(' Funiculì, Funiculà!  ') = 'funiculi funicula',
  'accents, punctuation and whitespace are normalised');

-- Room creation, joining, readiness ------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birrevision_create('Birrevision prova', array['sanremo'], 2)$$,
  '42501', null, 'an outsider cannot create a room'
);
reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision prova', array['sanremo'], 2, 1, 30, 30, 8, 100)$$,
  'a member creates a solo-testable room'
);
select lives_ok(
  $$select public.birrevision_create('Birrevision squadra', array['sanremo'], 2, 2, 30, 30, 8, 100)$$,
  'a member creates a room with a two-player minimum'
);
reset role;
insert into test_games
select 'prova', game_id, room_code from public.birrevision_games where title = 'Birrevision prova';
insert into test_games
select 'squadra', game_id, room_code from public.birrevision_games where title = 'Birrevision squadra';
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select is(
  (select phase from public.birrevision_games where title = 'Birrevision prova'),
  'lobby'::public.birrevision_phase, 'a new room opens in the lobby'
);
select is(
  (select count(*)::int from public.birrevision_players
    where game_id = (select game_id from public.birrevision_games where title = 'Birrevision prova')),
  1, 'the creator is the first player'
);

select throws_ok(
  $$select public.birrevision_start(
      (select id from test_games where label = 'squadra'))$$,
  '55000', null, 'the host cannot start below the configured minimum'
);

reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join(
      (select code from test_games where label = 'squadra'))$$,
  'a member joins by room code'
);
select lives_ok(
  $$select public.birrevision_set_ready(
      (select id from test_games where label = 'squadra'), true)$$,
  'a player marks themselves ready'
);
select is(
  (select count(*)::int from public.birrevision_players
    where game_id = (select id from test_games where label = 'squadra')
      and ready),
  2, 'both players are ready'
);

reset role;
select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join(
      (select code from test_games where label = 'squadra'))$$,
  'a third member joins'
);
select lives_ok(
  $$select public.birrevision_leave(
      (select id from test_games where label = 'squadra'))$$,
  'a player leaves before the start'
);

-- Start and server-authoritative scheduling ----------------------------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start(
      (select id from test_games where label = 'squadra'))$$,
  'the host starts with the minimum met'
);
select is(
  (select phase from public.birrevision_games where title = 'Birrevision squadra'),
  'playing'::public.birrevision_phase, 'the room is playing'
);
select is(
  (select count(*)::int from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'squadra')),
  2, 'the configured rounds are created'
);
select ok(
  (select start_at > now() from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'squadra')
      and round_no = 1),
  'the first round starts in the future on the server clock'
);
select is(
  ((select public.birrevision_get_state(
      (select id from test_games where label = 'squadra')))->>'reveals'),
  '{}'::text, 'unrevealed answers are absent from the read model'
);

-- Answers, deadlines, idempotent transitions --------------------------------

reset role;
update public.birrevision_rounds
set start_at = now() - interval '5 seconds', reveal_at = now() + interval '1 minute'
where game_id = (select id from test_games where label = 'squadra')
  and round_no = 1;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_advance_if_due(
      (select id from test_games where label = 'squadra'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'squadra') and round_no = 1),
      (select start_at from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'squadra') and round_no = 1))$$,
  'a client advances the round at the server start deadline'
);
select lives_ok(
  $$select public.birrevision_submit_answer(
      (select id from test_games where label = 'squadra'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'squadra')
          and round_no = 1),
      'La canzone del sole', 'I Quattro Gatti')$$,
  'a player submits title and artist'
);
select lives_ok(
  $$select public.birrevision_submit_answer(
      (select id from test_games where label = 'squadra'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'squadra')
          and round_no = 1),
      'Altra canzone', 'Altro artista')$$,
  'a repeated submission is silently ignored'
);
reset role;
select is(
  (select title_input from public.birrevision_answers answer
    where answer.round_id = (select id from public.birrevision_rounds
      where game_id = (select id from test_games where label = 'squadra')
        and round_no = 1)
      and answer.user_id = '22222222-2222-2222-2222-222222222222'),
  'La canzone del sole', 'the first guess is kept'
);

reset role;
update public.birrevision_rounds
set reveal_at = now() - interval '1 minute'
where game_id = (select id from test_games where label = 'squadra')
  and round_no = 1;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'squadra'))$$,
  'reconnection sync advances both due deadlines without cron'
);
select is(
  (select status from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'squadra')
      and round_no = 1),
  'revealed'::public.birrevision_round_status, 'the round is revealed'
);
reset role;
select is(
  (select count(*)::int from public.birrevision_round_events
    where round_id = (select id from public.birrevision_rounds
      where game_id = (select id from test_games where label = 'squadra')
        and round_no = 1)),
  2, 'exactly one start and one reveal transition are recorded'
);
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select ok(
  (select salsicce > 100 from public.birrevision_players
    where game_id = (select id from test_games where label = 'squadra')
      and user_id = '22222222-2222-2222-2222-222222222222'),
  'a correct answer earns the base award plus a speed bonus'
);
select ok(
  ((select public.birrevision_get_state(
      (select id from test_games where label = 'squadra')))->'reveals'
    ->>((select id::text from public.birrevision_rounds
      where game_id = (select id from test_games where label = 'squadra')
        and round_no = 1)))::jsonb ? 'title',
  'the correct answer appears only after the reveal'
);
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'squadra'))$$,
  'a duplicate transition call is harmless'
);
select ok(
  (select salsicce from public.birrevision_players
    where game_id = (select id from test_games where label = 'squadra')
      and user_id = '22222222-2222-2222-2222-222222222222') < 200,
  'the duplicate call does not score the round twice'
);
select is(
  (select status from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'squadra')
      and round_no = 2),
  'scheduled'::public.birrevision_round_status, 'the next round is scheduled immediately'
);

-- Finish, winners and exactly-once conversion -------------------------------

reset role;
update public.birrevision_rounds
set start_at = now() - interval '2 minutes', reveal_at = now() - interval '1 minute'
where game_id = (select id from test_games where label = 'squadra')
  and round_no = 2;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'squadra'))$$,
  'the final round finishes the game'
);
select is(
  (select phase from public.birrevision_games where title = 'Birrevision squadra'),
  'finished'::public.birrevision_phase, 'the game is finished'
);
select is(
  (select winner_ids from public.birrevision_games where title = 'Birrevision squadra'),
  array['22222222-2222-2222-2222-222222222222']::uuid[],
  'the highest Salsicce total wins'
);
reset role;
select is(
  (select count(*)::int from public.birrevision_rewards
    where game_id = (select id from test_games where label = 'squadra')),
  1, 'only the winner has a reward row'
);
select is(
  (select count(*)::int from public.point_transactions
    where reason = 'birrevision_conversion'
      and source_id = (select source_id from public.birrevision_rewards
        where game_id = (select id from test_games where label = 'squadra'))),
  1, 'one ledger row backs the conversion'
);
reset role;
select lives_ok(
  $$select private.birrevision_award_rewards(
      (select id from test_games where label = 'squadra'))$$,
  'a repeated settlement call succeeds'
);
select is(
  (select count(*)::int from public.birrevision_rewards
    where game_id = (select id from test_games where label = 'squadra')),
  1, 'the repeated settlement adds no second reward'
);

-- Ties, cancelled games and the daily cap -----------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision pari', array['sanremo'], 1, 2, 30, 30, 8, 100)$$,
  'a tie-test room is created'
);
reset role;
insert into test_games
select 'pari', game_id, room_code from public.birrevision_games where title = 'Birrevision pari';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join(
      (select code from test_games where label = 'pari'))$$,
  'the second player joins the tie-test room'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start(
      (select id from test_games where label = 'pari'))$$,
  'the tie-test room starts'
);
reset role;
update public.birrevision_players
set salsicce = 500 where game_id = (select id from test_games where label = 'pari');
update public.birrevision_rounds
set start_at = now() - interval '2 minutes', reveal_at = now() - interval '1 minute'
where game_id = (select id from test_games where label = 'pari');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'pari'))$$,
  'the tied game finishes'
);
select is(
  (select count(*)::int from public.birrevision_games
    where title = 'Birrevision pari'
      and array_length(winner_ids, 1) = 2),
  1, 'both tied top scorers are winners'
);
reset role;
select is(
  (select count(*)::int from public.birrevision_rewards
    where game_id = (select id from test_games where label = 'pari')),
  2, 'both winners receive a reward row'
);

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision annullata', array['sanremo'], 1, 1, 30, 30, 8, 100)$$,
  'a cancellation-test room is created'
);
reset role;
insert into test_games
select 'annullata', game_id, room_code from public.birrevision_games where title = 'Birrevision annullata';
update public.special_games set status = 'cancelled'
where id = (select id from test_games where label = 'annullata');
select lives_ok(
  $$select private.birrevision_award_rewards(
      (select id from test_games where label = 'annullata'))$$,
  'a cancelled game settles without error'
);
select is(
  (select count(*)::int from public.birrevision_rewards
    where game_id = (select id from test_games where label = 'annullata')),
  0, 'cancelled games pay nothing'
);

-- Daily cap ------------------------------------------------------------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision tetto', array['sanremo'], 1, 1, 30, 30, 8, 100)$$,
  'a cap-test room is created'
);
reset role;
insert into test_games
select 'tetto', game_id, room_code from public.birrevision_games where title = 'Birrevision tetto';
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start(
      (select id from test_games where label = 'tetto'))$$,
  'the cap-test room starts'
);
reset role;
update public.birrevision_players set salsicce = 20000
where game_id = (select id from test_games where label = 'tetto');
update public.birrevision_rounds
set start_at = now() - interval '2 minutes', reveal_at = now() - interval '1 minute'
where game_id = (select id from test_games where label = 'tetto');
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'tetto'))$$,
  'the cap-test game finishes'
);
reset role;
select is(
  (select sum(amount)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and reason = 'birrevision_conversion'
      and private.zurich_date(created_at) = private.current_zurich_date()),
  100, 'Birrevision conversions are capped at 100 Birre per Zurich day'
);

-- Deterministic host election, playback continuity and pause ----------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision host', array['sanremo'], 1, 1, 30, 30, 8, 100)$$,
  'a host-test room is created'
);
reset role;
insert into test_games
select 'host', game_id, room_code from public.birrevision_games where title = 'Birrevision host';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join(
      (select code from test_games where label = 'host'))$$,
  'the replacement host joins'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start(
      (select id from test_games where label = 'host'))$$,
  'the host-test room starts'
);
reset role;
update public.birrevision_rounds
set start_at = now() - interval '10 seconds', reveal_at = now() + interval '10 seconds'
where game_id = (select id from test_games where label = 'host');
create temporary table host_deadlines as
select start_at, reveal_at from public.birrevision_rounds
where game_id = (select id from test_games where label = 'host');
grant select on host_deadlines to authenticated;
update public.birrevision_players
set last_seen_at = now() - interval '10 minutes'
where game_id = (select id from test_games where label = 'host');
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_heartbeat(
      (select id from test_games where label = 'host'))$$,
  'a heartbeat elects a new host'
);
select is(
  (select host_id from public.birrevision_games where title = 'Birrevision host'),
  '22222222-2222-2222-2222-222222222222'::uuid, 'the connected player becomes host'
);
select ok(
  (select start_at = (select start_at from host_deadlines)
     and reveal_at = (select reveal_at from host_deadlines)
   from public.birrevision_rounds
   where game_id = (select id from test_games where label = 'host')),
  'host handover does not change the synchronized playback window'
);
select lives_ok(
  $$select public.birrevision_claim_host(
      (select id from test_games where label = 'host'),
      '11111111-1111-1111-1111-111111111111'::uuid)$$,
  'a stale host claim is harmless'
);
select is(
  (select host_id from public.birrevision_games where title = 'Birrevision host'),
  '22222222-2222-2222-2222-222222222222'::uuid, 'the stale claim cannot take the host role'
);

reset role;
update public.birrevision_players
set last_seen_at = now() - interval '10 minutes'
where game_id = (select id from test_games where label = 'host');
select public.run_due_maintenance();
select is(
  (select phase from public.birrevision_games where title = 'Birrevision host'),
  'paused'::public.birrevision_phase, 'a room with no connected players is paused'
);
select is(
  (select sum(salsicce)::int from public.birrevision_players
    where game_id = (select id from test_games where label = 'host')),
  0, 'the voided round awards no Salsicce'
);
reset role;
update public.birrevision_players
set last_seen_at = now()
where game_id = (select id from test_games where label = 'host')
  and user_id = '22222222-2222-2222-2222-222222222222';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync(
      (select id from test_games where label = 'host'))$$,
  'a returning player resumes the paused room'
);
select is(
  (select phase from public.birrevision_games where title = 'Birrevision host'),
  'playing'::public.birrevision_phase, 'the room is playing again'
);
select is(
  (select count(*)::int from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'host')
      and status = 'scheduled'),
  1, 'a fresh round is scheduled after the void'
);

-- Direct lobby discovery, code-free join and microsecond deadline tolerance --

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision aperta', array['sanremo'], 2, 2, 30, 30, 8, 100)$$,
  'a discoverable lobby is created'
);
reset role;
insert into test_games
select 'aperta', game_id, room_code from public.birrevision_games where title = 'Birrevision aperta';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select ok(
  (select public.birrevision_open_lobbies() @> jsonb_build_array(
    jsonb_build_object('id', (select id from test_games where label = 'aperta'))
  )),
  'an active member sees the open lobby without a code'
);
select lives_ok(
  $$select public.birrevision_join_room((select id from test_games where label = 'aperta'))$$,
  'an active member joins directly by room'
);
select is(
  (select count(*)::int from public.birrevision_players
    where game_id = (select id from test_games where label = 'aperta')),
  2, 'code-free join adds the player'
);
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start((select id from test_games where label = 'aperta'))$$,
  'the discoverable lobby starts'
);
reset role;
-- Server-generated now() carries microseconds; JS timestamps carry milliseconds.
update public.birrevision_rounds
set start_at = now() - interval '3 seconds',
    reveal_at = now() + interval '30 seconds'
where game_id = (select id from test_games where label = 'aperta') and round_no = 1;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_advance_if_due(
      (select id from test_games where label = 'aperta'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'aperta') and round_no = 1),
      date_trunc('milliseconds', (select start_at from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'aperta') and round_no = 1)))$$,
  'a millisecond client deadline matches a microsecond server deadline'
);
select is(
  (select status from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'aperta') and round_no = 1),
  'playing'::public.birrevision_round_status,
  'the round starts after the tolerance fix'
);

-- Host cancellation and player leave during a match -------------------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision annulla', array['sanremo'], 2, 2, 30, 30, 8, 100)$$,
  'a cancellation room is created'
);
reset role;
insert into test_games
select 'annulla', game_id, room_code from public.birrevision_games where title = 'Birrevision annulla';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join_room((select id from test_games where label = 'annulla'))$$,
  'the second player joins the cancellation room'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start((select id from test_games where label = 'annulla'))$$,
  'the cancellation room starts'
);
reset role;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birrevision_cancel_game((select id from test_games where label = 'annulla'))$$,
  '42501', null, 'a non-host cannot cancel the game'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_cancel_game((select id from test_games where label = 'annulla'))$$,
  'the host cancels the game'
);
select is(
  (select phase from public.birrevision_games where title = 'Birrevision annulla'),
  'cancelled'::public.birrevision_phase, 'the cancelled game is marked cancelled'
);
select is(
  (select status from public.special_games where id = (select id from test_games where label = 'annulla')),
  'cancelled'::public.game_status, 'the shared game status is cancelled'
);
select ok(
  not ((select public.birrevision_list_my_games()) @>
    jsonb_build_array(jsonb_build_object('id', (select id from test_games where label = 'annulla')))),
  'a cancelled game is removed from the member’s active game list'
);
reset role;
select is(
  (select count(*)::int from public.birrevision_rewards
    where game_id = (select id from test_games where label = 'annulla')),
  0, 'a cancelled game creates no rewards'
);

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision esco', array['sanremo'], 2, 2, 30, 30, 8, 100)$$,
  'a leave room is created'
);
reset role;
insert into test_games
select 'esco', game_id, room_code from public.birrevision_games where title = 'Birrevision esco';
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_join_room((select id from test_games where label = 'esco'))$$,
  'the second player joins the leave room'
);
reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start((select id from test_games where label = 'esco'))$$,
  'the leave room starts'
);
reset role;
update public.birrevision_rounds
set start_at = now() - interval '3 seconds', reveal_at = now() + interval '30 seconds'
where game_id = (select id from test_games where label = 'esco') and round_no = 1;
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_advance_if_due(
      (select id from test_games where label = 'esco'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'esco') and round_no = 1),
      (select start_at from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'esco') and round_no = 1))$$,
  'the round opens before the player answers'
);
select lives_ok(
  $$select public.birrevision_submit_answer(
      (select id from test_games where label = 'esco'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'esco') and round_no = 1),
      'La canzone del sole', 'I Quattro Gatti')$$,
  'the second player submits an answer before leaving'
);
select lives_ok(
  $$select public.birrevision_leave_game((select id from test_games where label = 'esco'))$$,
  'a player leaves during a round'
);
reset role;
select is(
  (select count(*)::int from public.birrevision_players
    where game_id = (select id from test_games where label = 'esco')),
  1, 'only the host remains'
);
select is(
  (select count(*)::int from public.birrevision_answers
    where game_id = (select id from test_games where label = 'esco')),
  0, 'the departed player’s un-scored answer is removed'
);
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birrevision_leave_game((select id from test_games where label = 'esco'))$$,
  '42501', null, 'a departed player cannot act on the room again'
);
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_leave_game((select id from test_games where label = 'esco'))$$,
  'the last player leaves'
);
reset role;
select is(
  (select phase from public.birrevision_games where title = 'Birrevision esco'),
  'cancelled'::public.birrevision_phase, 'a room with nobody left is cancelled'
);

-- Temporary Deezer provider hook ---------------------------------------------

reset role;
select is(
  private.birrevision_clip_url(
    (select id from public.birrevision_songs where clip_path = '/birrevision/audio/brv-01.wav')),
  '/birrevision/audio/brv-01.wav',
  'dev clip paths stay static'
);
insert into public.birrevision_songs
  (title, artist, category_id, clip_path, provider_url, clip_offset_seconds, clip_duration_seconds)
values
  ('Canzone Deezer', 'Artista Deezer',
    (select id from public.birrevision_categories where slug = 'sanremo'),
    'deezer:999999', 'https://cdns-preview-d.deezer.com/test.mp3', 0, 30);
select is(
  private.birrevision_clip_url(
    (select id from public.birrevision_songs where clip_path = 'deezer:999999')),
  '/api/birrevision/clip/' || (select id from public.birrevision_songs where clip_path = 'deezer:999999'),
  'Deezer clips resolve to an opaque same-origin proxy path'
);

-- Artist-only scoring and inter-round reveal hold ---------------------------

reset role;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_create('Birrevision artista', array['sanremo'], 2, 1, 30, 30, 8, 100)$$,
  'an artist-only scoring room is created'
);
reset role;
insert into test_games
select 'artista', game_id, room_code from public.birrevision_games where title = 'Birrevision artista';
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_start((select id from test_games where label = 'artista'))$$,
  'the artist-only room starts'
);
reset role;
update public.birrevision_rounds
set start_at = now() - interval '3 seconds', reveal_at = now() + interval '30 seconds'
where game_id = (select id from test_games where label = 'artista') and round_no = 1;
create temporary table qa_artist as
select artist from public.birrevision_songs
where id = (select song_id from public.birrevision_rounds
  where game_id = (select id from test_games where label = 'artista') and round_no = 1);
grant select on qa_artist to authenticated;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_advance_if_due(
      (select id from test_games where label = 'artista'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'artista') and round_no = 1),
      (select start_at from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'artista') and round_no = 1))$$,
  'the artist-only round opens'
);
select lives_ok(
  $$select public.birrevision_submit_answer(
      (select id from test_games where label = 'artista'),
      (select id from public.birrevision_rounds
        where game_id = (select id from test_games where label = 'artista') and round_no = 1),
      'Titolo completamente sbagliato',
      (select artist from qa_artist))$$,
  'a player guesses only the artist correctly'
);
reset role;
update public.birrevision_rounds
set reveal_at = now() - interval '1 second'
where game_id = (select id from test_games where label = 'artista') and round_no = 1;
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.birrevision_sync((select id from test_games where label = 'artista'))$$,
  'the artist-only round is revealed'
);
reset role;
select ok(
  (select salsicce between 50 and 99 from public.birrevision_players
    where game_id = (select id from test_games where label = 'artista')),
  'an artist-only guess earns the artist award plus speed bonus'
);
select ok(
  (select start_at > now() + interval '12 seconds' from public.birrevision_rounds
    where game_id = (select id from test_games where label = 'artista') and round_no = 2),
  'the next song waits for the reveal hold plus lead seconds'
);

-- Authorization --------------------------------------------------------------

reset role;
select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;
select throws_ok(
  $$select public.birrevision_get_state(
      (select id from test_games where label = 'host'))$$,
  '42501', null, 'an outsider cannot read room state'
);
reset role;

select * from finish();
rollback;
