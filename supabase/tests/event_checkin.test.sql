-- Event QR check-in: code visibility, time window, idempotency, and reward.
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
   'authenticated', 'authenticated', 'organizer@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('62222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('63333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'other@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('64444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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
  ('61111111-1111-1111-1111-111111111111', 'Organizzatore'),
  ('62222222-2222-2222-2222-222222222222', 'Membro'),
  ('63333333-3333-3333-3333-333333333333', 'Altro');

insert into public.memberships (user_id, role, status, removed_at)
values
  ('61111111-1111-1111-1111-111111111111', 'creator', 'active', null),
  ('62222222-2222-2222-2222-222222222222', 'member', 'active', null),
  ('63333333-3333-3333-3333-333333333333', 'member', 'active', null);

insert into public.events (organizer_id, title, starts_at, ends_at)
values
  ('61111111-1111-1111-1111-111111111111', 'In corso', now() - interval '1 hour', now() + interval '1 hour'),
  ('61111111-1111-1111-1111-111111111111', 'Futuro', now() + interval '1 day', now() + interval '1 day 2 hours'),
  ('61111111-1111-1111-1111-111111111111', 'Senza fine', now() - interval '30 minutes', null);

-- Capture the generated codes as superuser, before switching to authenticated.
-- A session setting stays readable after SET LOCAL ROLE changes.
select set_config(
  'test.codes',
  jsonb_object_agg(
    e.title,
    jsonb_build_object(
      'code', c.code,
      'shortCode', upper(substring(c.code from 1 for 6))
    )
  )::text,
  true
)
from public.events e
join public.event_checkin_codes c on c.event_id = e.id;

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('64444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.get_event_checkin_code((select id from public.events where title = 'In corso'))$$,
  '42501', null,
  'an outsider cannot read a check-in code'
);

select throws_ok(
  $$select public.check_in_to_event((select id from public.events where title = 'In corso'), 'X')$$,
  '42501', null,
  'an outsider cannot check in'
);

select throws_ok(
  $$select count(*) from public.event_checkin_codes$$,
  '42501', null,
  'an outsider cannot read the code table'
);

reset role;

-- ---------------------------------------------------------------------------
-- Member: code stays hidden, but check-in works
-- ---------------------------------------------------------------------------

select public.test_claims('62222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select count(*) from public.event_checkin_codes$$,
  '42501', null,
  'a member cannot read the code table'
);

select throws_ok(
  $$select public.get_event_checkin_code((select id from public.events where title = 'In corso'))$$,
  '42501', null,
  'a member cannot read the organizer code'
);

select throws_ok(
  $$insert into public.event_checkins (event_id, user_id)
    values ((select id from public.events where title = 'In corso'),
            '62222222-2222-2222-2222-222222222222')$$,
  '42501', null,
  'a member cannot write a check-in directly'
);

select throws_ok(
  $$select public.check_in_to_event((select id from public.events where title = 'In corso'), 'SBAGLIATO')$$,
  '22023', null,
  'a wrong code is rejected'
);

select throws_ok(
  $$select public.check_in_to_event(
      (select id from public.events where title = 'Futuro'),
      current_setting('test.codes')::jsonb -> 'Futuro' ->> 'code')$$,
  '22023', null,
  'a check-in before the event starts is rejected'
);

select is(
  (select (public.check_in_to_event(
    (select id from public.events where title = 'In corso'),
    current_setting('test.codes')::jsonb -> 'In corso' ->> 'code'
  ) ->> 'reward')::int),
  25,
  'a valid check-in awards 25 Birre'
);

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '62222222-2222-2222-2222-222222222222'
      and reason = 'event_checkin'),
  1,
  'one check-in writes one ledger row'
);

select is(
  (select sum(amount)::int from public.point_transactions
    where user_id = '62222222-2222-2222-2222-222222222222'
      and reason = 'event_checkin'),
  25,
  'the check-in award is 25 Birre'
);

select is(
  (select (public.check_in_to_event(
    (select id from public.events where title = 'In corso'),
    current_setting('test.codes')::jsonb -> 'In corso' ->> 'code'
  ) ->> 'already')::boolean),
  true,
  'a repeated check-in is reported as already present'
);

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '62222222-2222-2222-2222-222222222222'
      and reason = 'event_checkin'),
  1,
  'a repeated check-in does not pay twice'
);

select is(
  (select count(*)::int from public.event_checkins
    where user_id = '62222222-2222-2222-2222-222222222222'),
  1,
  'one member has one check-in row per event'
);

select is(
  (select count(*)::int from public.event_checkins),
  1,
  'a member sees check-ins for visible events'
);

reset role;

-- ---------------------------------------------------------------------------
-- Short code, events without an end time, and organizer access
-- ---------------------------------------------------------------------------

select public.test_claims('63333333-3333-3333-3333-333333333333', 'other@example.com');
set local role authenticated;

select is(
  (select (public.check_in_to_event(
    (select id from public.events where title = 'Senza fine'),
    current_setting('test.codes')::jsonb -> 'Senza fine' ->> 'shortCode'
  ) ->> 'reward')::int),
  25,
  'the short code works while an open-ended event is running'
);

reset role;

select public.test_claims('61111111-1111-1111-1111-111111111111', 'organizer@example.com');
set local role authenticated;

select is(
  (select public.get_event_checkin_code((select id from public.events where title = 'In corso')) -> 'shortCode'),
  (select to_jsonb(current_setting('test.codes')::jsonb -> 'In corso' ->> 'shortCode')),
  'the organizer receives the code and its manual short form'
);

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '61111111-1111-1111-1111-111111111111'
      and reason = 'event_checkin_organizer'),
  2,
  'the organizer earns one reward per check-in'
);

select is(
  (select sum(amount)::int from public.point_transactions
    where user_id = '61111111-1111-1111-1111-111111111111'
      and reason = 'event_checkin_organizer'),
  20,
  'the organizer earns 10 Birre per participant'
);

reset role;

select * from finish();
rollback;
