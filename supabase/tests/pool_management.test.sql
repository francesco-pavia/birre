-- Pool management: creator edit/withdraw before first draw, administrator
-- removal from future draws, and withdrawal of the last entry per type (pgTAP).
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

create or replace function public.test_daily_pool_id(p_title text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select id from public.daily_pool_entries where title = p_title limit 1;
$$;

create or replace function public.test_daily_pool_status(p_title text)
returns text
language sql
security definer
set search_path = ''
as $$
  select status::text from public.daily_pool_entries where title = p_title limit 1;
$$;

create or replace function public.test_team_pool_id(p_kind text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select id from public.team_challenge_entries where kind::text = p_kind limit 1;
$$;

create or replace function public.test_team_pool_status(p_kind text)
returns text
language sql
security definer
set search_path = ''
as $$
  select status::text from public.team_challenge_entries where kind::text = p_kind limit 1;
$$;

create or replace function public.test_team_pool_id_by_objective(p_objective text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select id from public.team_challenge_entries where objective = p_objective limit 1;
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

insert into public.daily_pool_entries (
  kind, created_by, title, options, photo_path, answer_month, answer_year
)
values
  ('poll', '11111111-1111-1111-1111-111111111111', 'Primo sondaggio', array['A', 'B'], null, null, null),
  ('poll', '11111111-1111-1111-1111-111111111111', 'Secondo sondaggio', array['C', 'D'], null, null, null),
  ('photo', '11111111-1111-1111-1111-111111111111', 'Quando è stata scattata questa foto?', null,
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 6, 2026);

insert into public.team_challenge_entries (kind, created_by, objective, form, evidence, unit)
values
  ('head_to_head', '11111111-1111-1111-1111-111111111111', 'Passi della squadra', 'numeric', 'numeric_result', 'passi'),
  ('head_to_head', '11111111-1111-1111-1111-111111111111', 'Chilometri insieme', 'numeric', 'numeric_result', 'km'),
  ('within_team', '11111111-1111-1111-1111-111111111111', 'Foto di gruppo', 'task', 'proof', null);

-- ---------------------------------------------------------------------------
-- Outsider and non-owner
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.list_admin_pool_entries()$$,
  '42501', null, 'an outsider cannot list the pools'
);

select throws_ok(
  $$select public.withdraw_daily_pool_entry(public.test_daily_pool_id('Primo sondaggio'))$$,
  '42501', null, 'an outsider cannot withdraw an entry'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.edit_daily_pool_entry(
      public.test_daily_pool_id('Primo sondaggio'),
      'Titolo rubato', array['X', 'Y'], null, null, null, null)$$,
  '42501', null, 'only the creator can edit an entry'
);

reset role;

-- ---------------------------------------------------------------------------
-- Creator edit and withdraw before first draw
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.edit_daily_pool_entry(
      public.test_daily_pool_id('Primo sondaggio'),
      'Sondaggio aggiornato', array['Birre', 'Salsicce', 'Entrambi'], null, null, null, null)$$,
  'the creator can edit a poll before its first draw'
);

select is(
  (select array_length(options, 1) from public.daily_pool_entries
    where title = 'Sondaggio aggiornato'),
  3,
  'the edited options are stored'
);

select throws_ok(
  $$select public.edit_daily_pool_entry(
      public.test_daily_pool_id('Quando è stata scattata questa foto?'),
      'Foto aggiornata', null, null, null, null, null)$$,
  '22023', null, 'photo entries must be withdrawn and re-submitted'
);

select lives_ok(
  $$select public.withdraw_daily_pool_entry(
      public.test_daily_pool_id('Quando è stata scattata questa foto?'))$$,
  'the creator can withdraw the last entry of a type'
);

select is(
  public.test_daily_pool_status('Quando è stata scattata questa foto?'),
  'withdrawn',
  'the last daily entry is marked withdrawn'
);

select lives_ok(
  $$select public.withdraw_daily_pool_entry(
      public.test_daily_pool_id('Sondaggio aggiornato'))$$,
  'the creator can withdraw one of several polls'
);

select lives_ok(
  $$select public.withdraw_daily_pool_entry(
      public.test_daily_pool_id('Secondo sondaggio'))$$,
  'the creator can withdraw the remaining poll'
);

select lives_ok(
  $$select public.edit_team_pool_entry(
      public.test_team_pool_id('within_team'),
      'Foto di squadra aggiornata', null, null, true)$$,
  'the creator can edit a team entry before its draw'
);

select ok(
  (select require_all_members from public.team_challenge_entries
    where kind = 'within_team'),
  'the require-everyone flag is updated'
);

reset role;

-- ---------------------------------------------------------------------------
-- Locking after first draw, administrator removal
-- ---------------------------------------------------------------------------

-- Add another poll and lock it by marking it drawn.
insert into public.daily_pool_entries (kind, created_by, title, options)
values ('poll', '11111111-1111-1111-1111-111111111111', 'Terzo sondaggio', array['X', 'Y']);

update public.daily_pool_entries
set drawn_cycle = 1
where title = 'Terzo sondaggio';

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select throws_ok(
  $$select public.edit_daily_pool_entry(
      public.test_daily_pool_id('Terzo sondaggio'),
      'Troppo tardi', array['A', 'B'], null, null, null, null)$$,
  '55000', null, 'a drawn entry is locked for its creator'
);

select throws_ok(
  $$select public.withdraw_daily_pool_entry(
      public.test_daily_pool_id('Terzo sondaggio'))$$,
  '55000', null, 'a drawn entry cannot be withdrawn by its creator'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_admin_pool_entries()),
  7,
  'an administrator sees every pool entry'
);

select lives_ok(
  $$select public.admin_withdraw_daily_pool_entry(
      public.test_daily_pool_id('Terzo sondaggio'))$$,
  'an administrator can remove a drawn entry from future draws'
);

select lives_ok(
  $$select public.admin_withdraw_team_pool_entry(
      public.test_team_pool_id('within_team'))$$,
  'an administrator can remove the last entry of a type from future draws'
);

select is(
  public.test_team_pool_status('within_team'),
  'withdrawn',
  'administrator removal withdraws the last team entry'
);

select is(
  public.test_daily_pool_status('Terzo sondaggio'),
  'withdrawn',
  'administrator removal marks the entry withdrawn'
);

-- ---------------------------------------------------------------------------
-- Time-based retention: withdrawn proposals expire after 3 days
-- ---------------------------------------------------------------------------

reset role;

insert into public.daily_pool_entries (kind, created_by, title, options, status, withdrawn_at, drawn_cycle)
values
  ('poll', '11111111-1111-1111-1111-111111111111', 'Vecchia ritirata',
   array['A', 'B'], 'withdrawn', now() - interval '8 days', null),
  ('poll', '11111111-1111-1111-1111-111111111111', 'Recente ritirata',
   array['A', 'B'], 'withdrawn', now() - interval '2 days', null),
  ('poll', '11111111-1111-1111-1111-111111111111', 'Ancora attiva',
   array['A', 'B'], 'active', null, null),
  ('poll', '11111111-1111-1111-1111-111111111111', 'Ritirata sorteggiata',
   array['A', 'B'], 'withdrawn', now() - interval '30 days', 1);

insert into public.team_challenge_entries
  (kind, created_by, objective, form, evidence, unit, target, status, withdrawn_at)
values
  ('head_to_head', '11111111-1111-1111-1111-111111111111',
   'Vecchia sfida ritirata', 'numeric', 'numeric_result', 'km', null, 'withdrawn',
   now() - interval '9 days'),
  ('within_team', '11111111-1111-1111-1111-111111111111',
   'Recente sfida ritirata', 'task', 'proof', null, null, 'withdrawn',
   now() - interval '1 day');

select public.prune_withdrawn_pool_entries();

select is(
  (select count(*)::int from public.daily_pool_entries where title = 'Vecchia ritirata'),
  0,
  'a daily proposal withdrawn more than 3 days ago is deleted'
);

select is(
  (select count(*)::int from public.daily_pool_entries where title = 'Recente ritirata'),
  1,
  'a daily proposal withdrawn less than 3 days ago is kept'
);

select is(
  (select count(*)::int from public.daily_pool_entries where title = 'Ancora attiva'),
  1,
  'an active daily proposal is never deleted'
);

select is(
  (select count(*)::int from public.daily_pool_entries where title = 'Ritirata sorteggiata'),
  1,
  'a withdrawn proposal that was drawn is kept for history'
);

select is(
  (select count(*)::int from public.team_challenge_entries
    where objective = 'Vecchia sfida ritirata'),
  0,
  'an old withdrawn team challenge is deleted'
);

select is(
  (select count(*)::int from public.team_challenge_entries
    where objective = 'Recente sfida ritirata'),
  1,
  'a recent withdrawn team challenge is kept'
);

-- ---------------------------------------------------------------------------
-- Administrator permanent erase of retired proposals
-- ---------------------------------------------------------------------------

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, options, opens_at, closes_at,
  eligible_member_count
)
values (
  current_date, 'poll', public.test_daily_pool_id('Ritirata sorteggiata'),
  'Sondaggio storico', array['A', 'B'],
  now() - interval '2 days', now() - interval '1 day', 3
);

insert into public.team_weeks (starts_at, ends_at)
values (timestamptz '2020-01-06 00:00:00+01', timestamptz '2020-01-13 00:00:00+01');

insert into public.team_week_challenges (
  team_week_id, kind, pool_entry_id, objective, form, evidence, unit
)
select week.id, 'head_to_head',
       public.test_team_pool_id_by_objective('Recente sfida ritirata'),
       'Sfida storica', 'numeric', 'numeric_result', 'km'
from public.team_weeks week
where week.starts_at = timestamptz '2020-01-06 00:00:00+01';

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.admin_erase_pool_entry(
      public.test_daily_pool_id('Ritirata sorteggiata'), 'daily')$$,
  '42501', null, 'a plain member cannot erase a retired pool entry'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'admin@example.com');
set local role authenticated;

select lives_ok(
  $$select public.admin_erase_pool_entry(
      public.test_daily_pool_id('Ritirata sorteggiata'), 'daily')$$,
  'an administrator can permanently erase a retired daily entry'
);

select lives_ok(
  $$select public.admin_erase_pool_entry(
      public.test_team_pool_id_by_objective('Recente sfida ritirata'), 'team')$$,
  'an administrator can permanently erase a retired team entry'
);

select throws_ok(
  $$select public.admin_erase_pool_entry(
      public.test_daily_pool_id('Ancora attiva'), 'daily')$$,
  '55000', null, 'an active entry cannot be erased'
);

select throws_ok(
  $$select public.admin_erase_pool_entry(
      '00000000-0000-0000-0000-000000000000'::uuid, 'unknown')$$,
  '22023', null, 'an unknown pool source is rejected'
);

reset role;

select is(
  (select count(*)::int from public.daily_pool_entries
    where title = 'Ritirata sorteggiata'),
  0,
  'the erased daily proposal is gone'
);

select is(
  (select count(*)::int from public.team_challenge_entries
    where objective = 'Recente sfida ritirata'),
  0,
  'the erased team proposal is gone'
);

select is(
  (select pool_entry_id from public.daily_activities
    where title = 'Sondaggio storico'),
  null::uuid,
  'the played activity keeps its snapshot with a null pool reference'
);

select is(
  (select pool_entry_id from public.team_week_challenges
    where objective = 'Sfida storica'),
  null::uuid,
  'the played team week keeps its snapshot with a null pool reference'
);

select is(
  (select count(*)::int from public.daily_activities
    where title = 'Sondaggio storico'),
  1,
  'erasing a retired entry does not delete played activity history'
);

select * from finish();
rollback;
