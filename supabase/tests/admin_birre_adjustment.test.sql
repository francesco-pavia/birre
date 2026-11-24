-- Administrator Birre adjustments: authorization, audit, and bounds (pgTAP).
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
  ('71111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('72222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('73333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('74444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'removed@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('75555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000',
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
  ('71111111-1111-1111-1111-111111111111', 'Mastro'),
  ('72222222-2222-2222-2222-222222222222', 'Salsicciaro'),
  ('73333333-3333-3333-3333-333333333333', 'Membro'),
  ('74444444-4444-4444-4444-444444444444', 'Rimosso');

insert into public.memberships (user_id, role, status, removed_at)
values
  ('71111111-1111-1111-1111-111111111111', 'creator', 'active', null),
  ('72222222-2222-2222-2222-222222222222', 'admin', 'active', null),
  ('73333333-3333-3333-3333-333333333333', 'member', 'active', null),
  ('74444444-4444-4444-4444-444444444444', 'member', 'removed', now());

-- ---------------------------------------------------------------------------
-- Outsider and plain member are denied
-- ---------------------------------------------------------------------------

select public.test_claims('75555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', 25, null)$$,
  '42501', null,
  'an outsider cannot adjust Birre'
);

reset role;

select public.test_claims('73333333-3333-3333-3333-333333333333', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', 25, null)$$,
  '42501', null,
  'a plain member cannot adjust Birre, even themselves'
);

reset role;

-- ---------------------------------------------------------------------------
-- Administrator can add, subtract, and adjust themselves
-- ---------------------------------------------------------------------------

select public.test_claims('72222222-2222-2222-2222-222222222222', 'admin@example.com');
set local role authenticated;

select is(
  (select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', 50, 'Recupero') ->> 'amount')::int,
  50,
  'an administrator can add Birre to a member'
);

select is(
  (select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', -20, null) ->> 'amount')::int,
  -20,
  'an administrator can subtract Birre from a member'
);

select is(
  (select public.adjust_member_birre('72222222-2222-2222-2222-222222222222', 10, null) ->> 'amount')::int,
  10,
  'an administrator can adjust themselves'
);

select throws_ok(
  $$select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', 0, null)$$,
  '22023', null,
  'a zero amount is rejected'
);

select throws_ok(
  $$select public.adjust_member_birre('74444444-4444-4444-4444-444444444444', 25, null)$$,
  'P0002', null,
  'a removed member cannot be adjusted'
);

select throws_ok(
  $$select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', 25, repeat('x', 201))$$,
  '22023', null,
  'an overlong note is rejected'
);

reset role;

-- ---------------------------------------------------------------------------
-- Ledger audit (read as superuser, past the member-only SELECT policy)
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '73333333-3333-3333-3333-333333333333'
      and reason = 'admin_adjustment'),
  2,
  'both adjustments are recorded in the member ledger'
);

select is(
  (select sum(amount)::int from public.point_transactions
    where user_id = '73333333-3333-3333-3333-333333333333'
      and reason = 'admin_adjustment'),
  30,
  'the member net adjustment is +30 Birre'
);

select is(
  (select count(*)::int from public.point_transactions
    where user_id = '72222222-2222-2222-2222-222222222222'
      and reason = 'admin_adjustment'),
  1,
  'the self-adjustment is recorded too'
);

select is(
  (select count(*)::int from public.point_transactions
    where reason = 'admin_adjustment'
      and created_by = '72222222-2222-2222-2222-222222222222'),
  3,
  'every adjustment records the administrator who made it'
);

select is(
  (select note from public.point_transactions
    where reason = 'admin_adjustment' and amount = 50),
  'Recupero',
  'the optional note is stored on the ledger row'
);

-- The Creator has the same power.
select public.test_claims('71111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select is(
  (select public.adjust_member_birre('73333333-3333-3333-3333-333333333333', -5, null) ->> 'amount')::int,
  -5,
  'the Creator can also adjust Birre'
);

reset role;

select * from finish();
rollback;
