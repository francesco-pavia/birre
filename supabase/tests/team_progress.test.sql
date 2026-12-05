-- Cumulative head-to-head progress: repeated contributions, admin review,
-- approved totals, and weekly winner calculation (pgTAP).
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
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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

-- Test helper: read a contribution id by its note regardless of RLS.
create or replace function public.test_contrib_id(p_label text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select id from public.team_challenge_contributions where note = p_label;
$$;

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla'),
  ('44444444-4444-4444-4444-444444444444', 'Dario');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active'),
  ('44444444-4444-4444-4444-444444444444', 'admin', 'active');

insert into storage.objects (bucket_id, name)
values ('challenge-proof', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg');

insert into public.seasons (month_start, month_end, status)
values (
  date_trunc('month', now())::date,
  (date_trunc('month', now()) + interval '1 month - 1 day')::date,
  'active'
)
on conflict (month_start) do nothing;

insert into public.team_challenge_entries (
  kind, created_by, objective, form, evidence, unit
)
values (
  'head_to_head', '11111111-1111-1111-1111-111111111111',
  'Passi totali della squadra', 'numeric', 'numeric_result', 'passi'
);

with inserted as (
  insert into public.team_weeks (starts_at, ends_at, status)
  values (now() - interval '1 day', now() + interval '6 days', 'open')
  returning id
)
select set_config('test.week_id', (select id::text from inserted), false);

insert into public.team_assignments (team_week_id, user_id, team)
values
  (current_setting('test.week_id')::uuid, '11111111-1111-1111-1111-111111111111', 'birre'),
  (current_setting('test.week_id')::uuid, '22222222-2222-2222-2222-222222222222', 'birre'),
  (current_setting('test.week_id')::uuid, '33333333-3333-3333-3333-333333333333', 'salsicce'),
  (current_setting('test.week_id')::uuid, '44444444-4444-4444-4444-444444444444', 'salsicce');

insert into public.team_week_challenges (
  team_week_id, kind, pool_entry_id, objective, form, evidence, unit
)
values (
  current_setting('test.week_id')::uuid, 'head_to_head',
  (select id from public.team_challenge_entries),
  'Passi totali della squadra', 'numeric', 'numeric_result', 'passi'
);

-- ---------------------------------------------------------------------------
-- Submission
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 10, null, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  '42501', null, 'an outsider cannot log a contribution'
);

select throws_ok(
  $$select public.list_team_contribution_reviews()$$,
  '42501', null, 'an outsider cannot review contributions'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 100, 'Primo giro', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  'a member can log a contribution'
);

select lives_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 250, 'Secondo giro', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  'the same member can log another contribution'
);

select throws_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, -5, null, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  '22023', null, 'a contribution must be positive'
);

select throws_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 10, null, null)$$,
  '22023', null, 'a contribution without a photo is rejected'
);

select throws_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 10, null, 'missing.jpg')$$,
  '22023', null, 'a contribution with an unknown photo is rejected'
);

select is(
  (select count(*)::int from public.team_challenge_contributions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and team = 'birre'),
  2,
  'the team is derived from the assignment, not the client'
);

select is(
  (public.get_team_progress(current_setting('test.week_id')::uuid)
    -> 'myContributions' -> 0 ->> 'proofPath'),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg',
  'a member can see the proof of their own contribution'
);

select is(
  (public.get_team_progress(current_setting('test.week_id')::uuid) ->> 'birre'),
  '0',
  'pending contributions do not affect the live total'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.review_team_contribution(public.test_contrib_id('Primo giro'), true, null)$$,
  '42501', null, 'a plain member cannot review a contribution'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 200, 'Contributo avversario', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  'the other team can log its own contributions'
);

reset role;

-- ---------------------------------------------------------------------------
-- Review and live totals
-- ---------------------------------------------------------------------------

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_team_contribution_reviews()),
  3,
  'an Administrator sees all pending contributions'
);

select ok(
  (select bool_and(proof_path = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')
    from public.list_team_contribution_reviews()),
  'the review queue carries the photo proof of each contribution'
);

select lives_ok(
  $$select public.review_team_contribution(
      public.test_contrib_id('Primo giro'), true, null)$$,
  'an Administrator can approve a contribution'
);

select lives_ok(
  $$select public.review_team_contribution(
      public.test_contrib_id('Secondo giro'), true, null)$$,
  'a second contribution from the same member can also be approved'
);

select lives_ok(
  $$select public.review_team_contribution(
      public.test_contrib_id('Contributo avversario'), false, 'Non verificato')$$,
  'an Administrator can reject a contribution'
);

select throws_ok(
  $$select public.review_team_contribution(
      public.test_contrib_id('Primo giro'), true, null)$$,
  '22023', null, 'a contribution cannot be reviewed twice'
);

select is(
  (public.get_team_progress(current_setting('test.week_id')::uuid) ->> 'birre'),
  '350',
  'approved contributions from one team are summed'
);

select is(
  (public.get_team_progress(current_setting('test.week_id')::uuid) ->> 'salsicce'),
  '0',
  'a rejected contribution does not count'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 50, 'Terzo membro', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  'another member of the same team can add progress'
);

select is(
  (select count(*)::int from public.team_challenge_contributions),
  1,
  'a member only sees their own contributions through RLS'
);

reset role;

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.review_team_contribution(
      public.test_contrib_id('Terzo membro'), true, null)$$,
  'the last contribution is approved'
);

reset role;

select is(
  (public.get_team_progress(current_setting('test.week_id')::uuid) ->> 'birre'),
  '400',
  'contributions from multiple members accumulate into one team total'
);

select lives_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 10, null, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  'a contribution can be submitted without a note'
);

-- ---------------------------------------------------------------------------
-- Week close and finalization
-- ---------------------------------------------------------------------------

update public.team_weeks
set ends_at = now() - interval '1 hour'
where id = current_setting('test.week_id')::uuid;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_team_contribution(current_setting('test.week_id')::uuid, 10, null, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg')$$,
  '55000', null, 'contributions stop when the week closes'
);

reset role;

select private.finalize_team_week(
  current_setting('test.week_id')::uuid,
  (select ends_at from public.team_weeks where id = current_setting('test.week_id')::uuid) + interval '1 second',
  null
);

select is(
  (select team from public.team_score_transactions where reason = 'head_to_head'),
  'birre',
  'the team with the larger approved total wins'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '11111111-1111-1111-1111-111111111111'
      and reason = 'team_week_reward'),
  200,
  'the winning team score is distributed to an assigned member'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'
      and reason = 'team_week_reward'),
  0,
  'a team without approved contributions receives no reward from this challenge'
);

select * from finish();
rollback;
