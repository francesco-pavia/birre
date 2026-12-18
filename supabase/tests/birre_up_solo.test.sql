-- Birre Up! Solo: server validation, idempotency, daily caps, records,
-- leaderboard and owner-only result reads (pgTAP).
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

insert into public.memberships (user_id, role, status, joined_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', now() - interval '30 days'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', now() - interval '30 days'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active', now() - interval '30 days');

select private.ensure_season(private.current_season_month());

-- ---------------------------------------------------------------------------
-- Validation and idempotency
-- ---------------------------------------------------------------------------

select test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
select throws_ok(
  $$select public.submit_birre_up_run('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100, 60000, 2, 0)$$,
  '42501',
  'Member required',
  'an outsider cannot submit a run'
);

select test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
select throws_ok(
  $$select public.submit_birre_up_run('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 300, 5000, 2, 0)$$,
  '22023',
  'Impossible run result',
  'an altitude impossible for the run duration is rejected'
);
select throws_ok(
  $$select public.submit_birre_up_run('cccccccc-cccc-cccc-cccc-cccccccccccc', -5, 60000, 2, 0)$$,
  '22023',
  'Run result out of range',
  'negative altitude is rejected'
);

-- 144 m crosses two 72 m zones and is a first personal record: 2 * 5 + 10.
select is(
  (select (public.submit_birre_up_run('dddddddd-dddd-dddd-dddd-dddddddddddd', 144, 600000, 4, 2)->>'birreAwarded')::int),
  20,
  'first run pays two zone awards and one record award'
);
select is(
  (select count(*)::int from public.birre_up_runs where user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'one run row was stored'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_zone'),
  10,
  'zone award reached the ledger'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_record'),
  10,
  'record award reached the ledger'
);

select is(
  (select public.submit_birre_up_run('dddddddd-dddd-dddd-dddd-dddddddddddd', 144, 600000, 4, 2)->>'duplicate'),
  'true',
  'replaying a client run id reports a duplicate'
);
select is(
  (select count(*)::int from public.birre_up_runs where user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'the duplicate created no extra run row'
);
select is(
  (select count(*)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason in ('birre_up_zone', 'birre_up_record')),
  2,
  'the duplicate created no extra ledger rows'
);

-- ---------------------------------------------------------------------------
-- Daily caps
-- ---------------------------------------------------------------------------

-- 216 m crosses a third zone, but the record bonus was already paid today.
select is(
  (select (public.submit_birre_up_run('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 216, 600000, 6, 3)->>'birreAwarded')::int),
  5,
  'a higher run pays the new zone but no second record bonus'
);

-- Reaching the top crosses zones four and five, but the daily zone cap is 25.
select is(
  (select (public.submit_birre_up_run('ffffffff-ffff-ffff-ffff-ffffffffffff', 360, 600000, 8, 4)->>'birreAwarded')::int),
  10,
  'the remaining daily zone budget is paid'
);
select is(
  (select (public.submit_birre_up_run('12121212-1212-1212-1212-121212121212', 360, 600000, 8, 4)->>'birreAwarded')::int),
  0,
  'replaying the same altitude earns nothing'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_zone'),
  25,
  'zone awards stop at 25 per Zurich day'
);
select is(
  (select count(*)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_record'),
  1,
  'record bonus is paid at most once per day'
);

-- A run shorter than one minute is stored but pays nothing.
select is(
  (select (public.submit_birre_up_run('34343434-3434-3434-3434-343434343434', 10, 5000, 0, 0)->>'birreAwarded')::int),
  0,
  'a short run earns no reward'
);
select is(
  (select zones_completed from public.birre_up_runs
    where client_run_id = '34343434-3434-3434-3434-343434343434'),
  0,
  'zones completed are derived from altitude, not submitted by the client'
);

-- ---------------------------------------------------------------------------
-- Leaderboard and owner-only result reads
-- ---------------------------------------------------------------------------

select test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;
select is(
  (select count(*)::int from public.birre_up_runs),
  0,
  'a member cannot read another member’s runs'
);
reset role;
select is(
  (select count(*)::int from public.birre_up_leaderboard()),
  3,
  'the leaderboard includes every active member'
);

select test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
select is(
  (select best_altitude from public.birre_up_leaderboard() where user_id = '22222222-2222-2222-2222-222222222222'),
  360,
  'the best altitude comes from completed runs'
);
select is(
  (select is_viewer from public.birre_up_leaderboard() where user_id = '22222222-2222-2222-2222-222222222222'),
  true,
  'the viewer is identified in the leaderboard'
);
select is(
  (select best_time_ms from public.birre_up_leaderboard() where user_id = '22222222-2222-2222-2222-222222222222'),
  600000,
  'best time is the fastest run at the best altitude'
);

set local role authenticated;
select is(
  (select count(*)::int from public.birre_up_runs),
  5,
  'a member reads their own saved runs'
);
reset role;

select finish();
rollback;
