-- Scoring ledger, leaderboard, team weeks, and season badges (pgTAP).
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

select private.ensure_season('2026-10-01');
select private.ensure_season('2026-11-01');

insert into public.point_transactions
  (user_id, amount, reason, source_id, season_month, note)
values
  ('22222222-2222-2222-2222-222222222222', 100, 'correction', null, '2026-10-01', 'Ottobre Bruno'),
  ('33333333-3333-3333-3333-333333333333', 100, 'correction', null, '2026-10-01', 'Ottobre Carla'),
  ('11111111-1111-1111-1111-111111111111',  50, 'correction', null, '2026-10-01', 'Ottobre Alice'),
  ('44444444-4444-4444-4444-444444444444',  40, 'correction', null, '2026-10-01', 'Ottobre Dario'),
  ('22222222-2222-2222-2222-222222222222',  70, 'correction', null, '2026-11-01', 'Novembre Bruno'),
  ('33333333-3333-3333-3333-333333333333',  70, 'correction', null, '2026-11-01', 'Novembre Carla'),
  ('11111111-1111-1111-1111-111111111111',  30, 'correction', null, '2026-11-01', 'Novembre Alice'),
  ('44444444-4444-4444-4444-444444444444', 999, 'correction', null, '2026-11-01', 'Novembre Dario');

-- ---------------------------------------------------------------------------
-- Outsider: authenticated but not an active member
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.point_transactions),
  0,
  'an outsider cannot read the ledger'
);

select throws_ok(
  $$select public.get_monthly_leaderboard('2026-10-01')$$,
  '42501',
  null,
  'an outsider cannot read the leaderboard'
);

select throws_ok(
  $$select public.get_all_time_leaderboard()$$,
  '42501',
  null,
  'an outsider cannot read the all-time leaderboard'
);

select throws_ok(
  $$insert into public.point_transactions (user_id, amount, reason)
    values ('55555555-5555-5555-5555-555555555555', 10, 'correction')$$,
  '42501',
  null,
  'an outsider cannot write to the ledger'
);

select throws_ok(
  $$select public.ensure_current_team_week()$$,
  '42501',
  null,
  'an outsider cannot create a team week'
);

reset role;

-- ---------------------------------------------------------------------------
-- Active member: private ledger and dense ranking
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.point_transactions),
  2,
  'a member sees only their own ledger rows'
);

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'a member cannot read another member ledger'
);

select throws_ok(
  $$insert into public.point_transactions (user_id, amount, reason)
    values ('22222222-2222-2222-2222-222222222222', 10, 'correction')$$,
  '42501',
  null,
  'a member cannot award points directly'
);

select throws_ok(
  $$update public.point_transactions set amount = 999$$,
  '42501',
  null,
  'a member cannot change a ledger row'
);

select throws_ok(
  $$delete from public.point_transactions$$,
  '42501',
  null,
  'a member cannot delete ledger rows'
);

select is(
  (select count(*)::int from public.get_monthly_leaderboard('2026-10-01')),
  3,
  'the leaderboard contains active members only'
);

select is(
  (select count(*)::int from public.get_monthly_leaderboard('2026-10-01')
    where position = 1),
  2,
  'equal scores share the same dense position'
);

select is(
  (select score from public.get_monthly_leaderboard('2026-10-01')
    where user_id = '22222222-2222-2222-2222-222222222222'),
  100::bigint,
  'the leaderboard sums the member ledger for the season'
);

select is(
  (select position from public.get_monthly_leaderboard('2026-10-01')
    where user_id = '22222222-2222-2222-2222-222222222222'),
  1::bigint,
  'the viewer sees their own position'
);

select is(
  (select is_viewer from public.get_monthly_leaderboard('2026-10-01')
    where user_id = '22222222-2222-2222-2222-222222222222'),
  true,
  'the leaderboard marks the viewer row'
);

select is(
  (select count(*)::int from public.get_monthly_leaderboard('2026-10-01')
    where user_id = '44444444-4444-4444-4444-444444444444'),
  0,
  'a removed member does not appear in the current leaderboard'
);

select is(
  (select count(*)::int from public.get_monthly_leaderboard('2026-11-01')),
  3,
  'November standings include only active members'
);

select is(
  (select count(*)::int from public.get_monthly_leaderboard('2026-11-01')
    where user_id = '44444444-4444-4444-4444-444444444444'),
  0,
  'a removed member November score is not exposed'
);

-- ---------------------------------------------------------------------------
-- All-time leaderboard
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int from public.get_all_time_leaderboard()),
  3,
  'the all-time leaderboard contains active members only'
);

select is(
  (select score from public.get_all_time_leaderboard()
    where user_id = '22222222-2222-2222-2222-222222222222'),
  170::bigint,
  'the all-time leaderboard sums the whole ledger'
);

select is(
  (select position from public.get_all_time_leaderboard()
    where user_id = '22222222-2222-2222-2222-222222222222'),
  1::bigint,
  'the all-time leaderboard ranks by total score'
);

select is(
  (select is_viewer from public.get_all_time_leaderboard()
    where user_id = '22222222-2222-2222-2222-222222222222'),
  true,
  'the all-time leaderboard marks the viewer row'
);

select is(
  (select count(*)::int from public.get_all_time_leaderboard()
    where user_id = '44444444-4444-4444-4444-444444444444'),
  0,
  'a removed member does not appear in the all-time leaderboard'
);

reset role;

-- ---------------------------------------------------------------------------
-- Append-only guard
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.point_transactions set amount = 1$$,
  '42501',
  null,
  'the ledger rejects updates from every role'
);

select throws_ok(
  $$delete from public.point_transactions$$,
  '42501',
  null,
  'the ledger rejects deletes from every role'
);

-- ---------------------------------------------------------------------------
-- Team week: balanced assignment, fixed rosters, member visibility
-- ---------------------------------------------------------------------------

-- Keep the week id in a transaction-local setting: a temp table owned by
-- postgres is not reliably readable after switching to the authenticated role.
select set_config(
  'test.team_week_id',
  private.ensure_team_week('2026-11-18T10:00:00Z'::timestamptz)::text,
  true
);

select is(
  (select count(*)::int from public.team_assignments
    where team_week_id = current_setting('test.team_week_id')::uuid),
  3,
  'the Monday assignment includes every active member'
);

select is(
  (select max(team_count) - min(team_count)
    from (
      select count(*)::int as team_count
      from public.team_assignments a
      join public.team_weeks w on w.id = a.team_week_id
      where w.starts_at = '2026-11-15T23:00:00Z'::timestamptz
      group by a.team
    ) counts),
  1,
  'odd membership splits the teams with a difference of one'
);

create temporary table assignment_digest as
select md5(string_agg(user_id::text || ':' || team::text, ',' order by user_id)) as digest
from public.team_assignments
where team_week_id = current_setting('test.team_week_id')::uuid;

select private.ensure_team_week('2026-11-19T10:00:00Z'::timestamptz);

select is(
  (select md5(string_agg(user_id::text || ':' || team::text, ',' order by user_id))
    from public.team_assignments
    where team_week_id = current_setting('test.team_week_id')::uuid),
  (select digest from assignment_digest),
  'calling the assignment again does not reshuffle the teams'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.team_assignments
    where team_week_id = current_setting('test.team_week_id')::uuid),
  3,
  'a member can see the current team rosters'
);

reset role;

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.team_assignments
    where team_week_id = current_setting('test.team_week_id')::uuid),
  0,
  'an outsider cannot see team rosters'
);

reset role;

-- ---------------------------------------------------------------------------
-- Weekly finalization: full totals, removed members, idempotency, month boundary
-- ---------------------------------------------------------------------------

create temporary table reward_week as
select private.ensure_team_week('2026-05-27T12:00:00Z'::timestamptz) as week_id;

insert into public.team_assignments (team_week_id, user_id, team)
values (
  (select week_id from reward_week),
  '44444444-4444-4444-4444-444444444444',
  'birre'
)
on conflict do nothing;

insert into public.team_score_transactions
  (team_week_id, team, points, reason, source_id)
values
  ((select week_id from reward_week), 'birre', 200, 'head_to_head',
   'aaaaaaaa-0000-0000-0000-000000000001'),
  ((select week_id from reward_week), 'salsicce', 200, 'head_to_head',
   'aaaaaaaa-0000-0000-0000-000000000001'),
  ((select week_id from reward_week), 'birre', 200, 'within_team',
   'aaaaaaaa-0000-0000-0000-000000000002'),
  ((select week_id from reward_week), 'salsicce', 200, 'within_team',
   'aaaaaaaa-0000-0000-0000-000000000002');

select throws_ok(
  $$insert into public.team_score_transactions
      (team_week_id, team, points, reason, source_id)
    values ((select week_id from reward_week), 'birre', 200, 'head_to_head',
      'aaaaaaaa-0000-0000-0000-000000000003')$$,
  '23505',
  null,
  'a team cannot receive the same challenge award twice'
);

select private.finalize_team_week(
  (select week_id from reward_week),
  '2026-06-02T12:00:00Z'::timestamptz
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)),
  (select count(*)::int from public.team_assignments
    where team_week_id = (select week_id from reward_week)),
  'each assigned member receives exactly one weekly reward'
);

select is(
  (select count(distinct amount)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)),
  1,
  'both teams received the same full total'
);

select is(
  (select min(amount)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)),
  400,
  'the full team total is credited, not divided by team size'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)
      and user_id = '44444444-4444-4444-4444-444444444444'),
  1,
  'a member removed after assignment still receives the weekly reward'
);

select is(
  (select distinct season_month from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)),
  '2026-06-01'::date,
  'weekly rewards use the distribution month, not the challenge month'
);

select private.finalize_team_week(
  (select week_id from reward_week),
  '2026-06-02T12:00:00Z'::timestamptz
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select week_id from reward_week)),
  (select count(*)::int from public.team_assignments
    where team_week_id = (select week_id from reward_week)),
  'finalizing the same week twice does not duplicate rewards'
);

select is(
  (select status from public.team_weeks
    where id = (select week_id from reward_week)),
  'finalized'::public.team_week_status,
  'the week is marked finalized'
);

-- ---------------------------------------------------------------------------
-- Season badges: dense positions, removed members, idempotency
-- ---------------------------------------------------------------------------

select private.close_season('2026-10-01', '2026-11-01T12:00:00Z'::timestamptz);

select is(
  (select count(*)::int from public.season_badges
    where season_month = '2026-10-01'),
  4,
  'season badges include active members and removed members who scored'
);

select is(
  (select position from public.season_badges
    where season_month = '2026-10-01'
      and user_id = '11111111-1111-1111-1111-111111111111'),
  2,
  'dense ranking does not skip a position after a tie'
);

select is(
  (select position from public.season_badges
    where season_month = '2026-10-01'
      and user_id = '44444444-4444-4444-4444-444444444444'),
  3,
  'a removed member keeps their earned badge'
);

select is(
  (select status from public.seasons where month_start = '2026-10-01'),
  'closed'::public.season_status,
  'the season is marked closed'
);

select private.close_season('2026-10-01', '2026-11-01T12:00:00Z'::timestamptz);

select is(
  (select count(*)::int from public.season_badges
    where season_month = '2026-10-01'),
  4,
  'closing the season twice does not duplicate badges'
);

-- ---------------------------------------------------------------------------
-- Recent group-facing ledger: five movements with notes, active members only
-- ---------------------------------------------------------------------------

insert into public.point_transactions
  (user_id, amount, reason, season_month, note, created_at)
select '11111111-1111-1111-1111-111111111111', 1, 'correction', '2026-11-01',
       'Recente ' || seq.n,
       '2026-11-20T12:00:00Z'::timestamptz + seq.n * interval '1 hour'
from generate_series(1, 6) as seq(n);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select jsonb_array_length(public.get_member_ledger('11111111-1111-1111-1111-111111111111'))),
  5,
  'a member sees at most five recent movements of another active member'
);

select ok(
  (select bool_and(movement->>'note' like 'Recente %')
    from jsonb_array_elements(
      public.get_member_ledger('11111111-1111-1111-1111-111111111111')
    ) movement),
  'the five newest movements, including notes, are returned'
);

select throws_ok(
  $$select public.get_member_ledger('44444444-4444-4444-4444-444444444444')$$,
  '42501',
  null,
  'a removed member has no group-facing ledger'
);

reset role;

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.get_member_ledger('11111111-1111-1111-1111-111111111111')$$,
  '42501',
  null,
  'an outsider cannot read another member ledger through the function'
);

reset role;

select * from finish();
rollback;
