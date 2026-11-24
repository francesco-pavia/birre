-- Opt-in Web Push notifications: privacy, idempotency and delivery queue (pgTAP).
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
  ('81111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'organizer@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('82222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'subscribed@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('83333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'quiet@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('84444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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
  ('81111111-1111-1111-1111-111111111111', 'Organizzatore'),
  ('82222222-2222-2222-2222-222222222222', 'Iscritto'),
  ('83333333-3333-3333-3333-333333333333', 'Silenzioso');

insert into public.memberships (user_id, role, status)
values
  ('81111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('82222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('83333333-3333-3333-3333-333333333333', 'member', 'active');

insert into public.notification_preferences (user_id, games, events, season, week)
values
  ('82222222-2222-2222-2222-222222222222', true, true, true, true),
  ('83333333-3333-3333-3333-333333333333', false, false, false, false);

-- ---------------------------------------------------------------------------
-- Preferences and subscriptions are private to their owner
-- ---------------------------------------------------------------------------

select public.test_claims('82222222-2222-2222-2222-222222222222', 'subscribed@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.notification_preferences
   where user_id = '82222222-2222-2222-2222-222222222222'),
  1,
  'a member can read their own notification preferences'
);

select is(
  (select count(*)::int from public.notification_preferences
   where user_id = '83333333-3333-3333-3333-333333333333'),
  0,
  'a member cannot read another member''s preferences'
);

select throws_ok(
  $$insert into public.notification_preferences (user_id, events) values ('83333333-3333-3333-3333-333333333333', true)$$,
  '42501', null,
  'a member cannot write preferences for somebody else'
);

select lives_ok(
  $$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values ('82222222-2222-2222-2222-222222222222',
            'https://push.example.test/sub', 'key123', 'auth123')$$,
  'a member can store their own push subscription'
);

select is(
  (select count(*)::int from public.push_subscriptions
   where user_id = '83333333-3333-3333-3333-333333333333'),
  0,
  'a member cannot read another member''s subscription'
);

select is(
  (select count(*)::int from public.notification_queue),
  0,
  'a member cannot read the delivery queue'
);

select throws_ok(
  $$insert into public.notification_queue (user_id, category, title, body, url, source_key)
    values ('82222222-2222-2222-2222-222222222222', 'games', 'x', 'y', '/play', 'own')$$,
  '42501', null,
  'a member cannot queue notifications'
);

select throws_ok(
  $$select public.claim_push_notifications(10)$$,
  '42501', null,
  'a member cannot claim the delivery queue'
);

select throws_ok(
  $$select public.finish_push_notification(1, true)$$,
  '42501', null,
  'a member cannot acknowledge delivery'
);

select throws_ok(
  $$select private.notify_active_members('games', 'Spam', 'Spam', '/play', 'spam')$$,
  '42501', null,
  'a member cannot inject queue entries'
);

reset role;

-- ---------------------------------------------------------------------------
-- Triggers enqueue only for opted-in active members
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.events (id, organizer_id, title, starts_at)
    values ('91111111-1111-1111-1111-111111111111',
            '81111111-1111-1111-1111-111111111111',
            'Cena di prova', now() + interval '2 days')$$,
  'an event can be created'
);

select is(
  (select count(*)::int from public.notification_queue
   where source_key = 'event:91111111-1111-1111-1111-111111111111:created'
     and user_id = '82222222-2222-2222-2222-222222222222'),
  1,
  'a new event notifies the opted-in member'
);

select is(
  (select count(*)::int from public.notification_queue
   where user_id in ('81111111-1111-1111-1111-111111111111',
                     '83333333-3333-3333-3333-333333333333')),
  0,
  'the organizer and an opted-out member are not notified'
);

select lives_ok(
  $$insert into public.events (id, organizer_id, title, starts_at)
    values ('91111111-1111-1111-1111-111111111111',
            '81111111-1111-1111-1111-111111111111',
            'Cena di prova', now() + interval '2 days')
    on conflict (id) do nothing$$,
  'replaying the same event insert is harmless'
);

select is(
  (select count(*)::int from public.notification_queue
   where source_key like 'event:91111111-1111-1111-1111-111111111111:created'),
  1,
  'the same event never queues twice'
);

select lives_ok(
  $$select private.notify_active_members(
      'season', 'Nuova stagione', 'Test', '/ranking', 'season:test')$$,
  'the shared enqueue helper works'
);

select is(
  (select count(*)::int from public.notification_queue where source_key = 'season:test'),
  1,
  'time-based notifications reach only opted-in members'
);

select lives_ok($$select private.notify_due_daily_activity()$$, 'the daily sweep can enqueue');

select is(
  (select count(*)::int from public.notification_queue
   where category = 'games' and url = '/play'
     and source_key like 'daily:%'),
  1,
  'the daily notification is idempotent per Zurich day'
);

-- ---------------------------------------------------------------------------
-- The service-role sender can claim and finish rows
-- ---------------------------------------------------------------------------

set local role service_role;

select is(
  (select count(*)::int from public.claim_push_notifications(10)),
  3,
  'the sender claims all pending rows for subscribed, opted-in members'
);

reset role;

select is(
  (select count(*)::int from public.notification_queue where attempts = 1 and sent_at is null),
  3,
  'claiming increments the attempt count without marking delivery'
);

select is(
  (select count(*)::int from public.claim_push_notifications(10)),
  0,
  'the same rows are not claimed twice'
);

set local role service_role;
select lives_ok(
  $$select public.finish_push_notification(
      (select id from public.notification_queue where attempts = 1 limit 1),
      true, false, null)$$,
  'the sender can acknowledge a delivered notification'
);
reset role;

select is(
  (select count(*)::int from public.notification_queue where sent_at is not null),
  1,
  'acknowledged rows are marked sent'
);

select * from finish();
rollback;
