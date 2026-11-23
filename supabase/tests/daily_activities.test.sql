-- Daily activities: poll draw, voting, early close, bonus, and RLS (pgTAP).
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
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'removed@example.com', '', now(),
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

insert into public.memberships (user_id, role, status, removed_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', null),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', null),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active', null),
  ('44444444-4444-4444-4444-444444444444', 'member', 'removed', now());

insert into public.daily_pool_entries (kind, created_by, title, options)
values
  ('poll', '11111111-1111-1111-1111-111111111111', 'Prima domanda',
   array['Birre', 'Salsicce']),
  ('poll', '11111111-1111-1111-1111-111111111111', 'Seconda domanda',
   array['Sì', 'No', 'Forse']);

-- ---------------------------------------------------------------------------
-- Outsider: authenticated but not an active member
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.ensure_daily_activity()$$,
  '42501',
  null,
  'an outsider cannot draw the daily activity'
);

select throws_ok(
  $$select public.get_daily_activity(null)$$,
  '42501',
  null,
  'an outsider cannot read the daily activity'
);

select throws_ok(
  $$select public.vote_daily_poll(gen_random_uuid(), 0)$$,
  '42501',
  null,
  'an outsider cannot vote'
);

select throws_ok(
  $$select public.submit_poll('Domanda esterna', array['A', 'B'])$$,
  '42501',
  null,
  'an outsider cannot submit a poll'
);

reset role;

-- ---------------------------------------------------------------------------
-- Pool draw: no repeats until every active entry has been used
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int
    from (
      select (private.draw_pool_entry('poll')).id as id
      from generate_series(1, 2)
    ) drawn),
  2,
  'two draws return two pool entries'
);

select is(
  (select count(distinct id)::int
    from (
      select (private.draw_pool_entry('poll')).id as id
      from generate_series(1, 2)
    ) drawn),
  2,
  'the two draws return different entries'
);

select is(
  (select cycle from public.daily_pool_state where kind = 'poll'),
  2,
  'the poll pool reshuffles after every entry has been drawn'
);

reset role;

-- ---------------------------------------------------------------------------
-- Active member: draw, vote, change vote, early close, bonus
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.ensure_daily_activity()$$,
  'a member can draw today activity'
);

select is(
  (public.get_daily_activity(null) ->> 'kind'),
  'poll',
  'the drawn activity is the poll type available in the pool'
);

select is(
  (public.get_daily_activity(null) ->> 'status'),
  'open',
  'the daily activity starts open'
);

select is(
  jsonb_array_length(public.get_daily_activity(null) -> 'options'),
  (select coalesce(array_length(options, 1), 0)
    from public.daily_activities),
  'the activity exposes every poll option'
);

select is(
  (public.get_daily_activity(null) ->> 'eligible'),
  '3',
  'the eligible member count is captured when the activity opens'
);

select is(
  (select count(*)::int from public.daily_activities),
  1,
  'a member can read the daily activity row'
);

select is(
  (public.vote_daily_poll((select id from public.daily_activities), 0) ->> 'myOption'),
  '0',
  'a member vote is stored'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'daily_poll_vote'),
  25,
  'the first vote awards 25 Birre'
);

select is(
  (public.vote_daily_poll((select id from public.daily_activities), 1) ->> 'myOption'),
  '1',
  'a member can change their vote'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'daily_poll_vote'),
  25,
  'changing the vote does not award twice'
);

select is(
  (select count(*)::int from public.daily_participations),
  1,
  'a member sees their own participation'
);

select is(
  (select count(*)::int from public.daily_participations
    where user_id <> '22222222-2222-2222-2222-222222222222'),
  0,
  'a member cannot see other participations'
);

select throws_ok(
  $$insert into public.daily_participations (activity_id, user_id, option_index)
    values ((select id from public.daily_activities),
            '22222222-2222-2222-2222-222222222222', 0)$$,
  '42501',
  null,
  'a member cannot write a participation directly'
);

select throws_ok(
  $$insert into public.daily_pool_entries (kind, title, options)
    values ('poll', 'Diretto', array['A', 'B'])$$,
  '42501',
  null,
  'a member cannot insert a pool entry directly'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select is(
  (public.vote_daily_poll((select id from public.daily_activities), 0) ->> 'status'),
  'open',
  'the poll stays open while some members have not voted'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select is(
  (public.vote_daily_poll((select id from public.daily_activities), 0) ->> 'status'),
  'closed',
  'the poll closes early once every eligible member has voted'
);

select is(
  (public.get_daily_activity(null) ->> 'winner'),
  '0',
  'the plurality option is the winner'
);

select throws_ok(
  $$select public.vote_daily_poll((select id from public.daily_activities), 0)$$,
  '55000',
  null,
  'a closed poll rejects further votes'
);

reset role;

-- Members only see their own ledger rows, so cross-member totals are checked
-- after dropping the authenticated role.
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'),
  50,
  'a winning voter receives the vote award plus the bonus'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'),
  50,
  'every winning voter receives the bonus'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'),
  25,
  'a member on another option keeps only the vote award'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'daily_poll_bonus'),
  2,
  'the bonus is paid once per winning voter'
);

-- ---------------------------------------------------------------------------
-- Tie: no plurality bonus
-- ---------------------------------------------------------------------------

insert into public.daily_activities (
  activity_date,
  kind,
  pool_entry_id,
  title,
  options,
  opens_at,
  closes_at,
  eligible_member_count
)
values (
  '2026-11-01',
  'poll',
  (select id from public.daily_pool_entries where title = 'Prima domanda'),
  'Sondaggio in parità',
  array['Birre', 'Salsicce'],
  '2026-11-01T00:00:00+01:00',
  '2026-11-02T00:00:00+01:00',
  2
);

insert into public.daily_participations (activity_id, user_id, option_index)
values
  ((select id from public.daily_activities where activity_date = '2026-11-01'),
   '22222222-2222-2222-2222-222222222222', 0),
  ((select id from public.daily_activities where activity_date = '2026-11-01'),
   '33333333-3333-3333-3333-333333333333', 1);

select private.close_daily_activity(
  (select id from public.daily_activities where activity_date = '2026-11-01'),
  '2026-11-02T00:00:00+01:00'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'daily_poll_bonus'
      and source_id = (select id from public.daily_activities
                       where activity_date = '2026-11-01')),
  0,
  'a tie for the lead pays no bonus'
);

-- ---------------------------------------------------------------------------
-- Poll submission
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_poll('Domanda dal gruppo', array['Uno', 'Due'])$$,
  'a member can add a poll to the pool'
);

select is(
  (select count(*)::int from public.daily_pool_entries),
  1,
  'a member sees only the polls they submitted'
);

select is(
  (select count(*)::int from public.daily_pool_entries
    where kind = 'poll' and created_by = '22222222-2222-2222-2222-222222222222'),
  1,
  'the submitted poll belongs to its author'
);

select throws_ok(
  $$select public.submit_poll('Domanda', array['Uno'])$$,
  '22023',
  null,
  'a poll needs at least two options'
);

select throws_ok(
  $$select public.submit_poll('Domanda', array['Uno', 'uno'])$$,
  '22023',
  null,
  'poll options must be distinct'
);

reset role;

select * from finish();
rollback;
