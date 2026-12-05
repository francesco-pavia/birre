-- Weekly team challenges: pool, draw, team-derived submissions, review,
-- head-to-head scoring, weekly distribution, and proof retention (pgTAP).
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
   'authenticated', 'authenticated', 'admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('66666666-6666-6666-6666-666666666666', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'late@example.com', '', now(),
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
  ('33333333-3333-3333-3333-333333333333', 'admin', 'active');

insert into storage.objects (bucket_id, name)
values
  ('challenge-proof', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'),
  ('challenge-proof', 'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg');

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_team_challenge('within_team', 'Sfida esterna', 'task', 'proof', null, null, false)$$,
  '42501', null, 'an outsider cannot submit a team challenge'
);

select throws_ok(
  $$select public.submit_team_result(gen_random_uuid(), 'within_team', null, 'prova', null)$$,
  '42501', null, 'an outsider cannot submit a team result'
);

select throws_ok(
  $$select public.list_team_challenge_reviews()$$,
  '42501', null, 'an outsider cannot read the team review queue'
);

select throws_ok(
  $$select public.review_team_challenge(gen_random_uuid(), 'within_team', 'birre', true, null)$$,
  '42501', null, 'an outsider cannot review a team result'
);

select throws_ok(
  $$select public.list_expired_team_proof()$$,
  '42501', null, 'an outsider cannot list expired team proof'
);

reset role;

-- ---------------------------------------------------------------------------
-- Pool submission
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_team_challenge('head_to_head', 'Passi di squadra', 'numeric', 'numeric_result', 'passi', null, false)$$,
  'a member can submit a numeric head-to-head challenge'
);

select lives_ok(
  $$select public.submit_team_challenge('within_team', 'Foto di gruppo', 'task', 'proof', null, null, true)$$,
  'a member can submit a within-team task requiring everyone'
);

select throws_ok(
  $$select public.submit_team_challenge('head_to_head', 'Fai', 'numeric', 'numeric_result', 'passi', null, false)$$,
  '22023', null, 'a short objective is rejected'
);

select throws_ok(
  $$select public.submit_team_challenge('head_to_head', 'Obiettivo valido', 'task', 'proof', null, null, false)$$,
  '22023', null, 'a head-to-head challenge must compare numbers'
);

select throws_ok(
  $$select public.submit_team_challenge('within_team', 'Obiettivo valido', 'numeric', 'numeric_result', 'km', null, false)$$,
  '22023', null, 'a numeric within-team objective needs a target'
);

select throws_ok(
  $$select public.submit_team_challenge('within_team', 'Obiettivo valido', 'task', 'proof', 'km', 10, false)$$,
  '22023', null, 'a task cannot carry a unit or target'
);

select is(
  (select count(*)::int from public.team_challenge_entries),
  2,
  'a member sees only the team challenges they submitted'
);

-- ---------------------------------------------------------------------------
-- Weekly draw and submission
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.ensure_current_team_week()$$,
  'a member can start the current team week'
);

select is(
  (select count(*)::int from public.team_week_challenges),
  2,
  'the week draws one challenge of each kind'
);

select is(
  (select count(*)::int from public.team_week_challenges
    where kind = 'head_to_head'),
  1,
  'the week has exactly one head-to-head challenge'
);

select is(
  (select count(*)::int from public.team_week_challenges
    where kind = 'within_team'),
  1,
  'the week has exactly one within-team challenge'
);

select is(
  (select require_all_members from public.team_week_challenges
    where kind = 'within_team'),
  true,
  'the require-everyone flag is snapshotted into the week'
);

select is(
  (select count(*)::int from public.team_assignments),
  3,
  'every active member is assigned to a team'
);

select lives_ok(
  $$select public.ensure_current_team_week()$$,
  'starting the week again is harmless'
);

select is(
  (select count(*)::int from public.team_week_challenges),
  2,
  'a repeated call does not draw more challenges'
);

-- The team is derived from the assignment, not from the client.
select is(
  (select count(*)::int from public.team_challenge_submissions),
  0,
  'the week starts with no team results'
);

select throws_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'head_to_head', null, null, null)$$,
  '22023', null, 'a numeric head-to-head result is required'
);

select lives_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'within_team', null,
      'Prova iniziale', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg')$$,
  'a member can submit proof for their team'
);

select throws_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'within_team', null, 'Solo testo', null)$$,
  '22023', null, 'a within-team result without a photo is rejected'
);

select is(
  (select review_status from public.team_challenge_submissions
    where kind = 'within_team'),
  'pending',
  'submitting proof creates a pending team result'
);

select lives_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'head_to_head', 12, null,
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg')$$,
  'a member can submit their team head-to-head result with a photo'
);

select ok(
  (select note is null from public.team_challenge_submissions
    where kind = 'head_to_head'),
  'the note is optional when a photo is provided'
);

select throws_ok(
  $$insert into public.team_challenge_submissions
      (team_week_id, kind, team, review_status)
    values ((select id from public.team_weeks), 'within_team', 'birre', 'pending')$$,
  '42501', null, 'a member cannot write a team result directly'
);

select throws_ok(
  $$select public.list_team_challenge_reviews()$$,
  '42501', null, 'a plain member cannot see the review queue'
);

reset role;

-- A member who joined after the draw has no assignment for this week.
insert into public.memberships (user_id, role, status)
values ('66666666-6666-6666-6666-666666666666', 'member', 'active');

select public.test_claims('66666666-6666-6666-6666-666666666666', 'late@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'within_team', null, 'prova',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg')$$,
  '42501', null, 'a member without an assignment for the week cannot submit'
);

reset role;

-- ---------------------------------------------------------------------------
-- Review and within-team points
-- ---------------------------------------------------------------------------

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_team_challenge_reviews()),
  2,
  'an Administrator sees both pending team results'
);

select lives_ok(
  $$select public.review_team_challenge(
      (select id from public.team_weeks), 'within_team',
      (select team from public.team_assignments
        where user_id = '22222222-2222-2222-2222-222222222222'),
      false, 'Prova non chiara')$$,
  'an Administrator can reject a team result'
);

select is(
  (select count(*)::int from public.team_score_transactions
    where reason = 'within_team'),
  0,
  'a rejection awards no team points'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_team_result(
      (select id from public.team_weeks), 'within_team', null,
      'Nuova prova della squadra',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg')$$,
  'a rejected team can resubmit with proof'
);

select is(
  (select review_status from public.team_challenge_submissions
    where kind = 'within_team'),
  'pending',
  'a resubmission returns to pending'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.review_team_challenge(
      (select id from public.team_weeks), 'within_team',
      (select team from public.team_assignments
        where user_id = '22222222-2222-2222-2222-222222222222'),
      true, null)$$,
  'an Administrator can approve a team result'
);

select lives_ok(
  $$select public.review_team_challenge(
      (select id from public.team_weeks), 'head_to_head',
      (select team from public.team_assignments
        where user_id = '22222222-2222-2222-2222-222222222222'),
      true, null)$$,
  'an Administrator can approve a head-to-head result'
);

select throws_ok(
  $$select public.review_team_challenge(
      (select id from public.team_weeks), 'within_team',
      (select team from public.team_assignments
        where user_id = '22222222-2222-2222-2222-222222222222'),
      true, null)$$,
  '22023', null, 'a team result cannot be reviewed twice'
);

select is(
  (select count(*)::int from public.list_team_challenge_reviews()),
  0,
  'approved results leave the queue'
);

reset role;

-- Team ledger totals are readable only by the owner role here.
select is(
  (select coalesce(sum(points), 0)::int from public.team_score_transactions
    where reason = 'within_team'),
  200,
  'within-team approval gives that team 200 points immediately'
);

select is(
  (select coalesce(sum(points), 0)::int from public.team_score_transactions
    where reason = 'head_to_head'),
  0,
  'head-to-head points are not awarded before the week ends'
);

-- Head-to-head now scores the sum of approved contributions.
insert into public.team_challenge_contributions (
  team_week_id, team, user_id, value, review_status, reviewed_at
)
values (
  (select id from public.team_weeks),
  (select team from public.team_assignments
    where user_id = '22222222-2222-2222-2222-222222222222'),
  '22222222-2222-2222-2222-222222222222',
  12,
  'approved',
  now()
);

-- ---------------------------------------------------------------------------
-- Finalization: missing result counts as zero, then full distribution
-- ---------------------------------------------------------------------------

select private.finalize_team_week(
  (select id from public.team_weeks),
  (select ends_at from public.team_weeks) + interval '1 second',
  null
);

select is(
  (select coalesce(sum(points), 0)::int from public.team_score_transactions
    where reason = 'head_to_head'),
  200,
  'the team with the only head-to-head result wins 200 points'
);

select is(
  (select team from public.team_score_transactions where reason = 'head_to_head'),
  (select team from public.team_assignments
    where user_id = '22222222-2222-2222-2222-222222222222'),
  'the winning points go to the team with the approved result'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'team_week_reward'),
  400,
  'a member of the leading team receives the full 400 points'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward' and amount = 400),
  (select count(*)::int from public.team_assignments
    where team = (select team from public.team_assignments
                  where user_id = '22222222-2222-2222-2222-222222222222')),
  'every member of the leading team receives the full 400 points'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward'),
  (select count(*)::int from public.team_assignments
    where team = (select team from public.team_assignments
                  where user_id = '22222222-2222-2222-2222-222222222222')),
  'members of a team with zero points receive no ledger row'
);

select private.finalize_team_week(
  (select id from public.team_weeks),
  (select ends_at from public.team_weeks) + interval '2 days',
  null
);

select is(
  (select count(*)::int from public.team_score_transactions
    where reason in ('head_to_head', 'within_team')),
  2,
  'finalizing again does not add team score transactions'
);

-- ---------------------------------------------------------------------------
-- No results from either team: no head-to-head award at all
-- ---------------------------------------------------------------------------

insert into public.team_weeks (starts_at, ends_at, status, finalized_at)
values (
  '2026-01-05T00:00:00+01:00',
  '2026-01-12T00:00:00+01:00',
  'open',
  null
);

insert into public.team_assignments (team_week_id, user_id, team)
values
  ((select id from public.team_weeks where starts_at = '2026-01-05T00:00:00+01:00'),
   '11111111-1111-1111-1111-111111111111', 'birre'),
  ((select id from public.team_weeks where starts_at = '2026-01-05T00:00:00+01:00'),
   '33333333-3333-3333-3333-333333333333', 'salsicce');

insert into public.team_week_challenges (
  team_week_id, kind, pool_entry_id, objective, form, evidence, unit
)
values (
  (select id from public.team_weeks where starts_at = '2026-01-05T00:00:00+01:00'),
  'head_to_head',
  (select id from public.team_challenge_entries where kind = 'head_to_head'),
  'Passi di squadra', 'numeric', 'numeric_result', 'passi'
);

select private.finalize_team_week(
  (select id from public.team_weeks where starts_at = '2026-01-05T00:00:00+01:00'),
  '2026-01-12T00:00:00+01:00',
  null
);

select is(
  (select count(*)::int from public.team_score_transactions
    where team_week_id = (select id from public.team_weeks
                          where starts_at = '2026-01-05T00:00:00+01:00')
      and reason = 'head_to_head'),
  0,
  'a week with no results from either team pays no head-to-head points'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'team_week_reward'
      and source_id = (select id from public.team_weeks
                       where starts_at = '2026-01-05T00:00:00+01:00')),
  0,
  'no weekly reward is distributed when neither team earned points'
);

-- ---------------------------------------------------------------------------
-- A reported contribution beats a missing one; equal totals tie
-- ---------------------------------------------------------------------------

insert into public.team_weeks (starts_at, ends_at, status, finalized_at)
values
  ('2025-12-15T00:00:00+01:00', '2025-12-22T00:00:00+01:00', 'open', null),
  ('2025-12-22T00:00:00+01:00', '2025-12-29T00:00:00+01:00', 'open', null);

insert into public.team_assignments (team_week_id, user_id, team)
select week.id, member.user_id, member.team
from public.team_weeks week
cross join (
  values
    ('11111111-1111-1111-1111-111111111111'::uuid, 'birre'::public.team_name),
    ('33333333-3333-3333-3333-333333333333'::uuid, 'salsicce'::public.team_name)
) as member(user_id, team)
where week.starts_at in (
  '2025-12-15T00:00:00+01:00'::timestamptz,
  '2025-12-22T00:00:00+01:00'::timestamptz
);

insert into public.team_week_challenges (
  team_week_id, kind, pool_entry_id, objective, form, evidence, unit
)
select week.id, 'head_to_head',
       (select id from public.team_challenge_entries where kind = 'head_to_head'),
       'Passi di squadra', 'numeric', 'numeric_result', 'passi'
from public.team_weeks week
where week.starts_at in (
  '2025-12-15T00:00:00+01:00'::timestamptz,
  '2025-12-22T00:00:00+01:00'::timestamptz
);

insert into public.team_challenge_contributions (
  team_week_id, team, user_id, value, review_status, reviewed_at
)
values
  ((select id from public.team_weeks where starts_at = '2025-12-15T00:00:00+01:00'),
   'birre', '11111111-1111-1111-1111-111111111111',
   1, 'approved', '2025-12-15T12:00:00+01:00'),
  ((select id from public.team_weeks where starts_at = '2025-12-22T00:00:00+01:00'),
   'birre', '11111111-1111-1111-1111-111111111111',
   10, 'approved', '2025-12-22T12:00:00+01:00'),
  ((select id from public.team_weeks where starts_at = '2025-12-22T00:00:00+01:00'),
   'salsicce', '33333333-3333-3333-3333-333333333333',
   10, 'approved', '2025-12-22T12:00:00+01:00');

select private.finalize_team_week(
  (select id from public.team_weeks where starts_at = '2025-12-15T00:00:00+01:00'),
  '2025-12-22T00:00:00+01:00',
  null
);

select private.finalize_team_week(
  (select id from public.team_weeks where starts_at = '2025-12-22T00:00:00+01:00'),
  '2025-12-29T00:00:00+01:00',
  null
);

select is(
  (select team from public.team_score_transactions
    where reason = 'head_to_head'
      and team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-15T00:00:00+01:00')),
  'birre',
  'a reported contribution beats a missing one'
);

select is(
  (select count(*)::int from public.team_score_transactions
    where reason = 'head_to_head'
      and team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-15T00:00:00+01:00')),
  1,
  'the team without a result earns no head-to-head points'
);

select is(
  (select count(*)::int from public.team_score_transactions
    where reason = 'head_to_head'
      and team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-22T00:00:00+01:00')),
  2,
  'two equal reported results tie and pay both teams'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'
      and reason = 'team_week_reward'
      and source_id = (select id from public.team_weeks
                       where starts_at = '2025-12-15T00:00:00+01:00')),
  0,
  'a team that did not report receives no weekly reward'
);

-- ---------------------------------------------------------------------------
-- Proof retention
-- ---------------------------------------------------------------------------

-- An older, already ended week carries the proof image.
insert into public.team_weeks (starts_at, ends_at, status, finalized_at)
values (
  '2025-12-01T00:00:00+01:00',
  '2025-12-08T00:00:00+01:00',
  'finalized',
  '2025-12-08T00:00:00+01:00'
);

insert into public.team_week_challenges (
  team_week_id, kind, pool_entry_id, objective, form, evidence
)
values (
  (select id from public.team_weeks where starts_at = '2025-12-01T00:00:00+01:00'),
  'within_team',
  (select id from public.team_challenge_entries where kind = 'within_team'),
  'Foto di gruppo',
  'task',
  'proof'
);

insert into public.team_challenge_submissions (
  team_week_id, kind, team, submitted_by, note, proof_path, review_status, reviewed_at
)
values (
  (select id from public.team_weeks where starts_at = '2025-12-01T00:00:00+01:00'),
  'within_team',
  'birre',
  '22222222-2222-2222-2222-222222222222',
  'Prova con foto',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg',
  'approved',
  '2025-12-08T00:00:00+01:00'
);

insert into public.team_challenge_contributions (
  team_week_id, team, user_id, value, proof_path, review_status, reviewed_at
)
values (
  (select id from public.team_weeks where starts_at = '2025-12-01T00:00:00+01:00'),
  'birre',
  '22222222-2222-2222-2222-222222222222',
  25,
  'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg',
  'approved',
  '2025-12-08T00:00:00+01:00'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_expired_team_proof()),
  2,
  'only team proof past the retention window is listed'
);

select lives_ok(
  $$select public.mark_team_proof_deleted(array[
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg',
      'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg'
  ])$$,
  'expired team proof can be marked deleted'
);

reset role;

select ok(
  (select proof_path is null from public.team_challenge_submissions
    where team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-01T00:00:00+01:00')),
  'the expired proof path is cleared'
);

select ok(
  (select proof_path is null from public.team_challenge_contributions
    where team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-01T00:00:00+01:00')),
  'the expired contribution proof path is cleared'
);

select is(
  (select review_status from public.team_challenge_submissions
    where team_week_id = (select id from public.team_weeks
                          where starts_at = '2025-12-01T00:00:00+01:00')),
  'approved',
  'the review decision survives proof deletion'
);

select * from finish();
rollback;
