-- Viewed markers for the cold-start weekly and season recaps (pgTAP).
-- Run with: supabase test db
--
-- The whole file runs in one transaction and rolls back.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, reauthentication_token
)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'viewer@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'other@example.com', '', now(),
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
  ('11111111-1111-1111-1111-111111111111', 'Viewer'),
  ('22222222-2222-2222-2222-222222222222', 'Other');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'member', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active');

select public.test_claims('11111111-1111-1111-1111-111111111111', 'viewer@example.com');
set local role authenticated;

select lives_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'week', '2026-11-23')$$,
  'a member can mark their own weekly recap as viewed'
);

select lives_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'season', '2026-11-01')$$,
  'a member can mark their own season recap as viewed'
);

select is(
  (select count(*)::int from public.recap_views
   where user_id = '11111111-1111-1111-1111-111111111111'),
  2,
  'the two recaps are tracked as separate rows'
);

select throws_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('22222222-2222-2222-2222-222222222222', 'week', '2026-11-23')$$,
  '42501', null,
  'a member cannot mark a recap as viewed for somebody else'
);

select throws_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'other', '2026-11-23')$$,
  '23514', null,
  'only the approved recap kinds can be stored'
);

select throws_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'week', 'not-a-date')$$,
  '23514', null,
  'a period key must be a YYYY-MM-DD date'
);

select is(
  (select count(*)::int from public.recap_views
   where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'a member cannot see another member''s viewed markers'
);

reset role;

update public.memberships
set status = 'removed', removed_at = now()
where user_id = '11111111-1111-1111-1111-111111111111';

set local role authenticated;

select throws_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'week', '2026-11-30')$$,
  '42501', null,
  'a removed member cannot write a viewed marker'
);

reset role;
set local role anon;

select throws_ok(
  $$insert into public.recap_views (user_id, kind, period_key)
    values ('11111111-1111-1111-1111-111111111111', 'week', '2026-12-07')$$,
  '42501', null,
  'anonymous users have no access to viewed markers'
);

reset role;

select * from finish();
rollback;
