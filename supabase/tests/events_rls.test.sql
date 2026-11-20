-- Events and RSVP policy tests (pgTAP).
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
   'authenticated', 'authenticated', 'organizer@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'removed@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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

insert into public.memberships (user_id, role, status, removed_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', null),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', null),
  ('33333333-3333-3333-3333-333333333333', 'member', 'removed', now());

insert into public.events (id, organizer_id, title, starts_at, ends_at, cancelled_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'Cena futura', now() + interval '2 days', null, null),
  ('aaaaaaaa-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   'Evento vecchio', now() - interval '40 days', now() - interval '40 days', null),
  ('aaaaaaaa-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
   'Evento recente', now() - interval '10 days', now() - interval '10 days', null),
  ('aaaaaaaa-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
   'Gita di tre giorni', now() + interval '3 days', now() + interval '5 days', null),
  ('aaaaaaaa-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111',
   'Evento annullato', now() + interval '4 days', null, now());

insert into public.event_responses (event_id, user_id, status)
values
  ('aaaaaaaa-0000-0000-0000-000000000002',
   '22222222-2222-2222-2222-222222222222', 'going'),
  ('aaaaaaaa-0000-0000-0000-000000000003',
   '11111111-1111-1111-1111-111111111111', 'maybe'),
  ('aaaaaaaa-0000-0000-0000-000000000003',
   '22222222-2222-2222-2222-222222222222', 'going'),
  ('aaaaaaaa-0000-0000-0000-000000000005',
   '22222222-2222-2222-2222-222222222222', 'going');

-- ---------------------------------------------------------------------------
-- Outsider: authenticated but not an active member
-- ---------------------------------------------------------------------------

select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.events),
  0,
  'an outsider cannot read events'
);

select is(
  (select count(*)::int from public.event_responses),
  0,
  'an outsider cannot read RSVPs'
);

select throws_ok(
  $$insert into public.events (title, starts_at) values ('Intruso', now() + interval '1 day')$$,
  '42501',
  null,
  'an outsider cannot create an event'
);

select throws_ok(
  $$insert into public.event_responses (event_id, status)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'going')$$,
  '42501',
  null,
  'an outsider cannot RSVP'
);

select throws_ok(
  $$select public.cancel_event('aaaaaaaa-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'an outsider cannot cancel an event'
);

reset role;

-- ---------------------------------------------------------------------------
-- Active member
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.events),
  3,
  'a member sees upcoming, ongoing, and recent past events only'
);

select is(
  (select count(*)::int from public.events
    where id = 'aaaaaaaa-0000-0000-0000-000000000002'),
  0,
  'events ended more than 30 days ago are hidden'
);

select is(
  (select count(*)::int from public.events
    where id = 'aaaaaaaa-0000-0000-0000-000000000005'),
  0,
  'cancelled events are hidden'
);

select is(
  (select count(*)::int from public.event_responses),
  2,
  'RSVPs of hidden events are hidden too'
);

select is(
  (select count(*)::int from public.event_responses
    where event_id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  2,
  'the RSVP list of a recent past event stays readable'
);

with inserted as (
  insert into public.events (title, starts_at)
  values ('Evento del membro', now() + interval '7 days')
  returning organizer_id
)
select is(
  (select organizer_id from inserted),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'a member creates an event and becomes its organizer'
);

select throws_ok(
  $$insert into public.events (organizer_id, title, starts_at)
    values ('11111111-1111-1111-1111-111111111111', 'Falso organizzatore', now() + interval '8 days')$$,
  '42501',
  null,
  'a member cannot create an event on behalf of someone else'
);

with inserted as (
  insert into public.events (id, title, starts_at)
  values ('bbbbbbbb-0000-0000-0000-000000000001',
          'Evento annullabile', now() + interval '9 days')
  returning id
)
select is(
  (select count(*)::int from inserted),
  1,
  'a member can create an event with an explicit id'
);

with updated as (
  update public.events
  set starts_at = now() + interval '10 days',
      ends_at = now() + interval '12 days',
      location = 'Rifugio'
  where id = 'bbbbbbbb-0000-0000-0000-000000000001'
  returning starts_at, ends_at
)
select is(
  (select ends_at - starts_at from updated),
  interval '2 days',
  'the organizer can change the schedule and place of their event'
);

select throws_ok(
  $$update public.events set cancelled_at = now()
    where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'cancellation cannot bypass the cancel_event function'
);

select lives_ok(
  $$select public.cancel_event('bbbbbbbb-0000-0000-0000-000000000001')$$,
  'a member can cancel an event they organize'
);

with updated as (
  update public.events set title = 'Dirottato'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001'
  returning 1
)
select is(
  (select count(*)::int from updated),
  0,
  'a member cannot edit another member''s event'
);

select throws_ok(
  $$delete from public.events where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  '42501',
  null,
  'clients cannot hard-delete events'
);

with inserted as (
  insert into public.event_responses (event_id, status)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'going')
  returning user_id
)
select is(
  (select user_id from inserted),
  '22222222-2222-2222-2222-222222222222'::uuid,
  'a member RSVPs as themselves'
);

with updated as (
  update public.event_responses set status = 'maybe'
  where event_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  returning status
)
select is(
  (select status from updated),
  'maybe'::public.rsvp_status,
  'a member can change their own RSVP'
);

select throws_ok(
  $$insert into public.event_responses (event_id, user_id, status)
    values ('aaaaaaaa-0000-0000-0000-000000000001',
            '11111111-1111-1111-1111-111111111111', 'going')$$,
  '42501',
  null,
  'a member cannot RSVP on behalf of someone else'
);

select throws_ok(
  $$update public.event_responses
    set user_id = '11111111-1111-1111-1111-111111111111'
    where event_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'a member cannot transfer their RSVP to someone else'
);

select throws_ok(
  $$insert into public.event_responses (event_id, status)
    values ('aaaaaaaa-0000-0000-0000-000000000003', 'going')$$,
  '42501',
  null,
  'a member cannot RSVP to an event that has ended'
);

select throws_ok(
  $$insert into public.event_responses (event_id, status)
    values ('aaaaaaaa-0000-0000-0000-000000000005', 'going')$$,
  '42501',
  null,
  'a member cannot RSVP to a cancelled event'
);

with deleted as (
  delete from public.event_responses
  where event_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  returning 1
)
select is(
  (select count(*)::int from deleted),
  1,
  'a member can remove their own RSVP before the event ends'
);

reset role;

-- ---------------------------------------------------------------------------
-- Organizer boundaries
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'organizer@example.com');
set local role authenticated;

select lives_ok(
  $$select public.cancel_event('aaaaaaaa-0000-0000-0000-000000000004')$$,
  'the organizer can cancel their own event'
);

select is(
  (select count(*)::int from public.events
    where id = 'aaaaaaaa-0000-0000-0000-000000000004'),
  0,
  'a cancelled event disappears from the organizer''s list as well'
);

select throws_ok(
  $$select public.cancel_event('aaaaaaaa-0000-0000-0000-000000000003')$$,
  'P0002',
  null,
  'an organizer cannot cancel another member''s event'
);

with updated as (
  update public.events set title = 'Modificato'
  where id = 'aaaaaaaa-0000-0000-0000-000000000003'
  returning 1
)
select is(
  (select count(*)::int from updated),
  0,
  'an organizer cannot edit another member''s event'
);

reset role;

-- ---------------------------------------------------------------------------
-- Removed member
-- ---------------------------------------------------------------------------

select public.test_claims('33333333-3333-3333-3333-333333333333', 'removed@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.events),
  0,
  'a removed member cannot read events'
);

select is(
  (select count(*)::int from public.event_responses),
  0,
  'a removed member cannot read RSVPs'
);

select throws_ok(
  $$insert into public.events (title, starts_at) values ('Dopo la rimozione', now() + interval '1 day')$$,
  '42501',
  null,
  'a removed member cannot create an event'
);

select throws_ok(
  $$select public.cancel_event('aaaaaaaa-0000-0000-0000-000000000001')$$,
  '42501',
  null,
  'a removed member cannot cancel an event'
);

reset role;

select * from finish();
