-- Confessionale degli Ubriachi: anonymous publication, one guess, immediate
-- answer, 25 Birre per correct guesser and no author leak to wrong guessers.
-- Run with: supabase test db. The whole file runs in one transaction.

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
  ('73000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'conf-creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('73000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'conf-wrong@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('73000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'conf-correct@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('73000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'conf-other@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('73000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'conf-outsider@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null);

create or replace function public.test_conf_claims(p_user_id uuid, p_email text)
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
  ('73000000-0000-0000-0000-000000000001', 'Autore'),
  ('73000000-0000-0000-0000-000000000002', 'Sbagliato'),
  ('73000000-0000-0000-0000-000000000003', 'Indovino'),
  ('73000000-0000-0000-0000-000000000004', 'Altro');

insert into public.memberships (user_id, role, status)
values
  ('73000000-0000-0000-0000-000000000001', 'creator', 'active'),
  ('73000000-0000-0000-0000-000000000002', 'member', 'active'),
  ('73000000-0000-0000-0000-000000000003', 'member', 'active'),
  ('73000000-0000-0000-0000-000000000004', 'member', 'active');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
)
on conflict (month_start) do nothing;

-- ---------------------------------------------------------------------------
-- Outsiders
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000005', 'conf-outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.create_confession('Confessione di un estraneo')$$,
  '42501', null, 'an outsider cannot publish a confession'
);
select throws_ok(
  $$select public.get_my_games()$$,
  '42501', null, 'an outsider cannot read games'
);
select throws_ok(
  $$select * from public.confession_games$$,
  '42501', null, 'the author id is not directly readable by clients'
);

reset role;

-- ---------------------------------------------------------------------------
-- Publication
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000001', 'conf-creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.create_confession('Confessione di prova')$$,
  'an active member publishes an anonymous confession'
);
select is(
  (select count(*)::int from public.confession_games where text = 'Confessione di prova'),
  1,
  'the confession is stored once'
);
select ok(
  (select closes_at > now() + interval '6 days'
     from public.confession_games where text = 'Confessione di prova'),
  'the confession closes seven days after publication'
);
select is(
  (select count(*)::int from public.point_transactions
    where reason = 'confessionale_prize'::public.point_reason),
  0,
  'publishing moves no Birre'
);
select throws_ok(
  $$select public.create_confession('ab')$$,
  '22023', null, 'a too short confession is rejected'
);

reset role;

-- ---------------------------------------------------------------------------
-- A wrong answer reveals nothing and pays nothing
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000002', 'conf-wrong@example.com');
set local role authenticated;

select is(
  (select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000004'::uuid)),
  jsonb_build_object('correct', false, 'authorId', null),
  'a wrong guess gets an immediate answer without the author'
);
select throws_ok(
  $$select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000001'::uuid)$$,
  '22023', null, 'a member has only one attempt'
);
select throws_ok(
  $$select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000002'::uuid)$$,
  '22023', null, 'a member cannot guess themselves'
);
select ok(
  (select (game->>'confessionAuthorId') is null
     from jsonb_array_elements(public.get_my_games()) game
    where game->>'id' = (select id::text from public.confession_games
                          where text = 'Confessione di prova')),
  'the wrong guesser does not see the author in the read model'
);
select is(
  (select count(*)::int from public.point_transactions
    where user_id = '73000000-0000-0000-0000-000000000002'
      and reason = 'confessionale_prize'::public.point_reason),
  0,
  'a wrong guess pays no Birre'
);

reset role;

-- ---------------------------------------------------------------------------
-- A correct answer reveals the author and pays exactly once
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000003', 'conf-correct@example.com');
set local role authenticated;

select is(
  (select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000001'::uuid)),
  jsonb_build_object('correct', true, 'authorId', '73000000-0000-0000-0000-000000000001'),
  'a correct guess reveals the author to that guesser only'
);
select throws_ok(
  $$select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000001'::uuid)$$,
  '22023', null, 'a correct guesser cannot submit a second attempt'
);
select ok(
  (select game->>'confessionAuthorId' = '73000000-0000-0000-0000-000000000001'
     from jsonb_array_elements(public.get_my_games()) game
    where game->>'id' = (select id::text from public.confession_games
                          where text = 'Confessione di prova')),
  'the correct guesser keeps seeing the author after the answer'
);
select is(
  (select count(*)::int from public.point_transactions
    where user_id = '73000000-0000-0000-0000-000000000003'
      and reason = 'confessionale_prize'::public.point_reason),
  1,
  'the award is written once'
);
select is(
  (select sum(amount)::int from public.point_transactions
    where user_id = '73000000-0000-0000-0000-000000000003'
      and reason = 'confessionale_prize'::public.point_reason),
  25,
  'a correct guess pays 25 Birre'
);

reset role;

-- ---------------------------------------------------------------------------
-- The author cannot guess; only the author can close early
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000001', 'conf-creator@example.com');
set local role authenticated;
select throws_ok(
  $$select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000002'::uuid)$$,
  '22023', null, 'the author cannot guess their own confession'
);
select ok(
  (select game->>'confessionAuthorId' = '73000000-0000-0000-0000-000000000001'
     from jsonb_array_elements(public.get_my_games()) game
    where game->>'id' = (select id::text from public.confession_games
                          where text = 'Confessione di prova')),
  'the author always sees their own confession'
);
reset role;

select public.test_conf_claims('73000000-0000-0000-0000-000000000002', 'conf-wrong@example.com');
set local role authenticated;
select throws_ok(
  $$select public.close_confession(
     (select id from public.confession_games where text = 'Confessione di prova'))$$,
  '42501', null, 'only the author can close a confession'
);
reset role;

select public.test_conf_claims('73000000-0000-0000-0000-000000000001', 'conf-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.close_confession(
     (select id from public.confession_games where text = 'Confessione di prova'))$$,
  'the author closes the confession early'
);
reset role;

select public.test_conf_claims('73000000-0000-0000-0000-000000000004', 'conf-other@example.com');
set local role authenticated;
select throws_ok(
  $$select public.submit_confession_guess(
     (select id from public.confession_games where text = 'Confessione di prova'),
     '73000000-0000-0000-0000-000000000001'::uuid)$$,
  '22023', null, 'no guesses are accepted after an early close'
);
select ok(
  (select (game->>'confessionAuthorId') is null
     from jsonb_array_elements(public.get_my_games()) game
    where game->>'id' = (select id::text from public.confession_games
                          where text = 'Confessione di prova')),
  'a member who did not guess never sees the author after close'
);
reset role;

-- ---------------------------------------------------------------------------
-- Seven-day expiry is swept by scheduled maintenance
-- ---------------------------------------------------------------------------

select public.test_conf_claims('73000000-0000-0000-0000-000000000001', 'conf-creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.create_confession('Confessione scaduta')$$,
  'a second confession is published for the expiry test'
);
reset role;

update public.confession_games
set created_at = now() - interval '8 days',
    closes_at = now() - interval '1 day'
where text = 'Confessione scaduta';

select lives_ok(
  $$select public.run_due_maintenance()$$,
  'scheduled maintenance runs with confession sweeping wired in'
);
select is(
  (select status from public.confession_games where text = 'Confessione scaduta'),
  'closed',
  'a seven-day-old confession is closed automatically'
);
select ok(
  (select closed_at is not null from public.confession_games where text = 'Confessione scaduta'),
  'the automatic close records a timestamp'
);

select finish();
rollback;
