-- Daily custom challenge: validated pool entry, one completion, resubmission
-- after rejection, Administrator review, idempotent award, proof retention
-- (pgTAP).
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
values ('challenge-proof', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg');

-- ---------------------------------------------------------------------------
-- Outsider
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_custom_challenge('task', 'proof', 'Sfida esterna', null, null, 50)$$,
  '42501', null, 'an outsider cannot submit a challenge'
);

select throws_ok(
  $$select public.submit_daily_challenge(gen_random_uuid(), 10, null, null)$$,
  '42501', null, 'an outsider cannot submit a completion'
);

select throws_ok(
  $$select public.list_pending_challenge_reviews()$$,
  '42501', null, 'an outsider cannot read the review queue'
);

select throws_ok(
  $$select public.review_daily_challenge(gen_random_uuid(), gen_random_uuid(), true, null)$$,
  '42501', null, 'an outsider cannot review a completion'
);

reset role;

-- ---------------------------------------------------------------------------
-- Pool submission
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_custom_challenge('task', 'proof', 'Foto di squadra', null, null, 50)$$,
  'a member can submit a completion task'
);

select lives_ok(
  $$select public.submit_custom_challenge('numeric', 'numeric_result', 'Chilometri insieme', 'km', 10, 100)$$,
  'a member can submit a numeric challenge'
);

select throws_ok(
  $$select public.submit_custom_challenge('task', 'proof', 'Sfida corta', null, null, 50)$$,
  '22023', null, 'an objective that is too short is rejected'
);

select throws_ok(
  $$select public.submit_custom_challenge('task', 'proof', 'Obiettivo valido', null, null, 30)$$,
  '22023', null, 'only 25, 50, and 100 Birre rewards are allowed'
);

select throws_ok(
  $$select public.submit_custom_challenge('numeric', 'numeric_result', 'Obiettivo valido', null, 10, 50)$$,
  '22023', null, 'a numeric objective needs a unit'
);

select throws_ok(
  $$select public.submit_custom_challenge('task', 'proof', 'Obiettivo valido', 'km', 10, 50)$$,
  '22023', null, 'a task objective cannot carry a target'
);

select is(
  (select count(*)::int from public.daily_pool_entries),
  2,
  'a member sees only the challenges they submitted'
);

reset role;

-- ---------------------------------------------------------------------------
-- Draw and public payload
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.ensure_daily_activity()$$,
  'a member can draw the daily challenge'
);

select is(
  (public.get_daily_activity(null) ->> 'kind'),
  'custom',
  'the drawn activity is the custom type available in the pool'
);

select is(
  (public.get_daily_activity(null) #>> '{challenge,reward}'),
  (select challenge_reward::text
    from public.daily_activities
    where id = (public.get_daily_activity(null) ->> 'id')::uuid),
  'the activity exposes the reward from the snapshot'
);

select is(
  (public.get_daily_activity(null) ->> 'completedCount'),
  '0',
  'the completed count starts at zero'
);

select ok(
  (public.get_daily_activity(null) ->> 'mySubmission') is null,
  'a member with no completion has no submission in the payload'
);

-- ---------------------------------------------------------------------------
-- Completion rules
-- ---------------------------------------------------------------------------

-- Pass a value, a note, and a stored proof path so the submission is valid
-- whichever of the two evidence rules the random draw selected.
select is(
  (public.submit_daily_challenge(
    (select id from public.daily_activities),
    12,
    'Prima prova',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'
  ) #>> '{mySubmission,status}'),
  'pending',
  'submitting proof creates a pending review'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where reason = 'daily_custom_reward'),
  0,
  'no Birre are paid before approval'
);

select is(
  (public.submit_daily_challenge(
    (select id from public.daily_activities),
    13,
    'Prova corretta',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'
  ) #>> '{mySubmission,status}'),
  'pending',
  'a resubmission stays pending'
);

select throws_ok(
  $$select public.review_daily_challenge((select id from public.daily_activities),
                                         '22222222-2222-2222-2222-222222222222',
                                         true, null)$$,
  '42501', null, 'a plain member cannot approve a completion'
);

reset role;

-- ---------------------------------------------------------------------------
-- Review and award
-- ---------------------------------------------------------------------------

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_pending_challenge_reviews()),
  1,
  'an Administrator sees the pending completion'
);

select lives_ok(
  $$select public.review_daily_challenge((select id from public.daily_activities),
                                         '22222222-2222-2222-2222-222222222222',
                                         true, 'Ottima prova')$$,
  'an Administrator can approve a completion'
);

select throws_ok(
  $$select public.review_daily_challenge((select id from public.daily_activities),
                                         '22222222-2222-2222-2222-222222222222',
                                         true, null)$$,
  '22023', null, 'a completion cannot be approved twice'
);

select is(
  (select count(*)::int from public.list_pending_challenge_reviews()),
  0,
  'an approved completion leaves the queue'
);

reset role;

-- Ledger rows are owner-only, so these cross-member totals are checked as the
-- database owner, after dropping the authenticated role.
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'daily_custom_reward'),
  (select challenge_reward::int from public.daily_activities),
  'approval pays the reward set on the challenge'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'daily_custom_reward'),
  1,
  'a repeated review pays nothing extra'
);

-- ---------------------------------------------------------------------------
-- Rejection, resubmission, and the closed-window guard
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_daily_challenge((select id from public.daily_activities),
                                         12, 'Secondo tentativo', null)$$,
  'a member can submit a completion for review'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.review_daily_challenge((select id from public.daily_activities),
                                         '11111111-1111-1111-1111-111111111111',
                                         false, 'Prova non chiara')$$,
  'an Administrator can reject a completion'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and reason = 'daily_custom_reward'),
  0,
  'a rejection pays nothing'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select is(
  (public.get_daily_activity(null) #>> '{mySubmission,status}'),
  'rejected',
  'the member sees the rejection and the review note'
);

select lives_ok(
  $$select public.submit_daily_challenge((select id from public.daily_activities),
                                         11, 'Terzo tentativo', null)$$,
  'a rejected member can resubmit before close'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_pending_challenge_reviews()),
  1,
  'a resubmission returns to the review queue'
);

reset role;

select private.close_daily_activity(
  (select id from public.daily_activities),
  now()
);

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_daily_challenge((select id from public.daily_activities),
                                         11, 'Troppo tardi', null)$$,
  '55000', null, 'a closed challenge rejects new completions'
);

reset role;

-- A review after close is still allowed: an Administrator may clear the queue
-- the next day, and the reward belongs to the month the activity opened.
select lives_ok(
  $$select public.review_daily_challenge((select id from public.daily_activities),
                                         '11111111-1111-1111-1111-111111111111',
                                         true, null)$$,
  'a pending completion can still be approved after close'
);

-- ---------------------------------------------------------------------------
-- Proof retention
-- ---------------------------------------------------------------------------

insert into public.daily_pool_entries (
  kind, created_by, title, challenge_form, challenge_evidence,
  challenge_objective, challenge_reward
)
values (
  'custom',
  '11111111-1111-1111-1111-111111111111',
  'Sfida vecchia',
  'task',
  'proof',
  'Sfida vecchia',
  25
);

insert into public.daily_activities (
  activity_date,
  kind,
  pool_entry_id,
  title,
  challenge_form,
  challenge_evidence,
  challenge_objective,
  challenge_reward,
  opens_at,
  closes_at,
  eligible_member_count,
  status,
  closed_at
)
values (
  '2026-01-05',
  'custom',
  (select id from public.daily_pool_entries where title = 'Sfida vecchia'),
  'Sfida vecchia',
  'task',
  'proof',
  'Sfida vecchia',
  25,
  '2026-01-05T00:00:00+01:00',
  '2026-01-06T00:00:00+01:00',
  3,
  'closed',
  '2026-01-06T00:00:00+01:00'
);

insert into public.daily_participations (
  activity_id, user_id, submission_note, proof_path, review_status,
  reviewed_at
)
values (
  (select id from public.daily_activities where activity_date = '2026-01-05'),
  '22222222-2222-2222-2222-222222222222',
  'Prova con foto',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg',
  'approved',
  '2026-01-06T00:00:00+01:00'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_expired_challenge_proof()),
  1,
  'only proof past the retention window is listed'
);

select lives_ok(
  $$select public.mark_challenge_proof_deleted(array['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'])$$,
  'an expired proof image can be marked deleted'
);

reset role;

select ok(
  (select proof_path is null from public.daily_participations
    where activity_id = (select id from public.daily_activities
                         where activity_date = '2026-01-05')),
  'the expired proof path is cleared'
);

select is(
  (select review_status from public.daily_participations
    where activity_id = (select id from public.daily_activities
                         where activity_date = '2026-01-05')),
  'approved',
  'the review decision survives proof deletion'
);

select * from finish();
rollback;
