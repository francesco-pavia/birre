-- Daily photo activity: submission, hidden answer, one guess, close scoring,
-- and image retention (pgTAP).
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
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  email_change_token_current,
  reauthentication_token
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
  ('33333333-3333-3333-3333-333333333333', 'Carla');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active');

-- The upload itself happens in the server action; the database only registers
-- an object that already exists in the private bucket.
insert into storage.objects (bucket_id, name)
values ('daily-photos', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg');

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_photo('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 2019)$$,
  '42501',
  null,
  'an outsider cannot submit a photo'
);

select throws_ok(
  $$select public.guess_daily_photo(gen_random_uuid(), 3, 2019)$$,
  '42501',
  null,
  'an outsider cannot guess'
);

select throws_ok(
  $$select public.list_expired_daily_photos()$$,
  '42501',
  null,
  'an outsider cannot list expired photos'
);

reset role;

-- ---------------------------------------------------------------------------
-- Submission
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_photo('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 2019)$$,
  'a member can submit a photo prompt'
);

select throws_ok(
  $$select public.submit_photo('non valido', 3, 2019)$$,
  '22023',
  null,
  'a path that is not an object name is rejected'
);

select throws_ok(
  $$select public.submit_photo('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg', 3, 2019)$$,
  '22023',
  null,
  'a path with no stored object is rejected'
);

select throws_ok(
  $$select public.submit_photo('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 13, 2019)$$,
  '22023',
  null,
  'an invalid month is rejected'
);

select throws_ok(
  $$select public.submit_photo('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 1899)$$,
  '22023',
  null,
  'an invalid year is rejected'
);

select is(
  (select count(*)::int from public.daily_pool_entries),
  1,
  'a member sees only the photo prompts they submitted'
);

select is(
  (select title from public.daily_pool_entries
    where photo_path = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'),
  'Quando è stata scattata questa foto?',
  'a blank title keeps the default photo prompt'
);

select lives_ok(
  $$select public.submit_photo(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 2019, null, 'Gita al lago')$$,
  'a member can supply an optional photo title'
);

select is(
  (select count(*)::int from public.daily_pool_entries
    where photo_path = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'
      and title = 'Gita al lago'),
  1,
  'the custom title is stored on the pool entry'
);

select throws_ok(
  $$select public.submit_photo(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 2019, null, 'abc')$$,
  '22023',
  null,
  'a title shorter than five characters is rejected'
);

select throws_ok(
  $$select public.submit_photo(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 3, 2019, null, repeat('x', 141))$$,
  '22023',
  null,
  'a title longer than 140 characters is rejected'
);

reset role;

-- ---------------------------------------------------------------------------
-- Draw and hidden answer
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.ensure_daily_activity()$$,
  'a member can draw the daily photo'
);

select is(
  (public.get_daily_activity(null) ->> 'kind'),
  'photo',
  'the drawn activity is the photo type available in the pool'
);

select is(
  (public.get_daily_activity(null) ->> 'photoPath'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg',
  'the activity exposes the stored image path'
);

select ok(
  (public.get_daily_activity(null) ->> 'answerMonth') is null,
  'the hidden month stays private while the activity is open'
);

select ok(
  (public.get_daily_activity(null) ->> 'answerYear') is null,
  'the hidden year stays private while the activity is open'
);

-- ---------------------------------------------------------------------------
-- One immutable guess, no award before close, no early close
-- ---------------------------------------------------------------------------

select is(
  (public.guess_daily_photo((select id from public.daily_activities), 4, 2019) ->> 'myGuessMonth'),
  '4',
  'a guess is stored'
);

select throws_ok(
  $$select public.guess_daily_photo((select id from public.daily_activities), 3, 2019)$$,
  '22023',
  null,
  'a second guess is rejected'
);

select throws_ok(
  $$select public.guess_daily_photo((select id from public.daily_activities), 0, 2019)$$,
  '22023',
  null,
  'an invalid guess month is rejected'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'daily_photo_correct'),
  0,
  'nothing is awarded before the activity closes'
);

select is(
  (select count(*)::int from public.daily_participations),
  1,
  'a member sees only their own guess'
);

select throws_ok(
  $$insert into public.daily_participations (activity_id, user_id, guess_month, guess_year)
    values ((select id from public.daily_activities),
            '22222222-2222-2222-2222-222222222222', 3, 2019)$$,
  '42501',
  null,
  'a member cannot write a guess directly'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select is(
  (public.guess_daily_photo((select id from public.daily_activities), 3, 2019) ->> 'status'),
  'open',
  'a correct guess is stored without closing the activity'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select is(
  (public.guess_daily_photo((select id from public.daily_activities), 3, 2019) ->> 'status'),
  'open',
  'the photo stays open even once every eligible member has guessed'
);

reset role;

-- A participation holds either a poll option or a photo guess, never both.
select throws_ok(
  $$insert into public.daily_participations
      (activity_id, user_id, option_index, guess_month, guess_year)
    values ((select id from public.daily_activities),
            '22222222-2222-2222-2222-222222222222', 0, 3, 2019)$$,
  '23514',
  null,
  'a participation cannot hold both a vote and a guess'
);

-- ---------------------------------------------------------------------------
-- Close: 50 Birre per correct guess, idempotent
-- ---------------------------------------------------------------------------

select private.close_daily_activity(
  (select id from public.daily_activities),
  now()
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and reason = 'daily_photo_correct'),
  50,
  'the photo submitter earns the same 50 Birre as everyone else'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'
      and reason = 'daily_photo_correct'),
  50,
  'a correct guess earns 50 Birre'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'daily_photo_correct'),
  0,
  'a wrong guess earns nothing'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'daily_photo_correct'),
  2,
  'only correct guessers are paid'
);

select private.close_daily_activity(
  (select id from public.daily_activities),
  now()
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'daily_photo_correct'),
  2,
  'closing again pays nothing extra'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (public.get_daily_activity(null) ->> 'answerMonth'),
  '3',
  'the answer month is revealed after close'
);

select is(
  (public.get_daily_activity(null) ->> 'answerYear'),
  '2019',
  'the answer year is revealed after close'
);

select is(
  (public.get_daily_activity(null) ->> 'correctCount'),
  '2',
  'the result counts how many members guessed correctly'
);

select throws_ok(
  $$select public.guess_daily_photo((select id from public.daily_activities), 3, 2019)$$,
  '55000',
  null,
  'a closed photo activity rejects guesses'
);

reset role;

-- ---------------------------------------------------------------------------
-- Image retention: 30 days after close
-- ---------------------------------------------------------------------------

insert into public.daily_pool_entries (
  kind, created_by, title, photo_path, answer_month, answer_year
)
values (
  'photo',
  '11111111-1111-1111-1111-111111111111',
  'Foto vecchia',
  'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg',
  6,
  2018
);

insert into public.daily_activities (
  activity_date,
  kind,
  pool_entry_id,
  title,
  photo_path,
  answer_month,
  answer_year,
  opens_at,
  closes_at,
  eligible_member_count,
  status,
  closed_at
)
values (
  '2026-01-05',
  'photo',
  (select id from public.daily_pool_entries where title = 'Foto vecchia'),
  'Foto vecchia',
  'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg',
  6,
  2018,
  '2026-01-05T00:00:00+01:00',
  '2026-01-06T00:00:00+01:00',
  3,
  'closed',
  '2026-01-06T00:00:00+01:00'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_expired_daily_photos()),
  1,
  'only images past the retention window are listed'
);

select lives_ok(
  $$select public.mark_daily_photos_deleted(array['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'])$$,
  'marking a photo that is still within retention is accepted'
);

reset role;

select ok(
  (select photo_path is not null from public.daily_activities
    where activity_date = private.current_zurich_date()),
  'a photo within retention cannot be hidden'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.mark_daily_photos_deleted(array['cccccccc-cccc-cccc-cccc-cccccccccccc.jpg'])$$,
  'an expired image can be marked deleted'
);

reset role;

select ok(
  (select photo_path is null from public.daily_activities
    where activity_date = '2026-01-05'),
  'the expired image path is cleared'
);

select is(
  (select answer_month::int from public.daily_activities
    where activity_date = '2026-01-05'),
  6,
  'the hidden answer survives image deletion'
);

select is(
  (select status from public.daily_pool_entries
    where id = (select pool_entry_id from public.daily_activities
                where activity_date = '2026-01-05')),
  'withdrawn',
  'a pool entry whose image is gone is withdrawn from future draws'
);

select * from finish();
rollback;
