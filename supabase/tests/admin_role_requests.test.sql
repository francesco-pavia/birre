-- Promotion asks from /privacy: only active members can submit, only admins
-- can read or dismiss, and an ask never changes anybody's role (pgTAP).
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
  ('81111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('82222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('83333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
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
  ('81111111-1111-1111-1111-111111111111', 'Membro'),
  ('82222222-2222-2222-2222-222222222222', 'Salsicciaro');

insert into public.memberships (user_id, role, status)
values
  ('81111111-1111-1111-1111-111111111111', 'member', 'active'),
  ('82222222-2222-2222-2222-222222222222', 'admin', 'active');

-- An authenticated account without active membership cannot ask.
select public.test_claims('83333333-3333-3333-3333-333333333333', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.submit_admin_role_request('Vorrei aiutare')$$,
  'P0001', null,
  'an outsider cannot submit a promotion request'
);

-- A plain member can ask, but only through the trusted RPC.
select public.test_claims('81111111-1111-1111-1111-111111111111', 'member@example.com');

select lives_ok(
  $$select public.submit_admin_role_request('Mi piacerebbe gestire il gruppo')$$,
  'an active member can submit their own request'
);

select throws_ok(
  $$insert into public.admin_role_requests (requester_id) values ('81111111-1111-1111-1111-111111111111')$$,
  '42501', null,
  'a member cannot insert a request row directly'
);

select throws_ok(
  $$select public.submit_admin_role_request(repeat('x', 201))$$,
  'P0001', null,
  'a request note longer than 200 characters is rejected'
);

select is(
  (select count(*)::int from public.admin_role_requests),
  0,
  'a member cannot read the request table'
);

select throws_ok(
  $$select public.dismiss_admin_role_request('81111111-1111-1111-1111-111111111111')$$,
  'P0001', null,
  'a member cannot dismiss a request'
);

select is(
  (select role from public.memberships
    where user_id = '81111111-1111-1111-1111-111111111111'),
  'member'::member_role,
  'asking does not change the requester''s role'
);

-- Administrators can read and dismiss requests.
select public.test_claims('82222222-2222-2222-2222-222222222222', 'admin@example.com');

select is(
  (select count(*)::int from public.admin_role_requests where status = 'pending'),
  1,
  'an administrator can see the pending request'
);

select is(
  (select note from public.admin_role_requests
    where requester_id = '81111111-1111-1111-1111-111111111111'),
  'Mi piacerebbe gestire il gruppo',
  'the stored note is the one submitted by the member'
);

select lives_ok(
  $$select public.dismiss_admin_role_request('81111111-1111-1111-1111-111111111111')$$,
  'an administrator can mark a request as handled'
);

select is(
  (select count(*)::int from public.admin_role_requests where status = 'pending'),
  0,
  'a dismissed request is no longer pending'
);

-- Asking again reopens the same row instead of creating a second one.
select public.test_claims('81111111-1111-1111-1111-111111111111', 'member@example.com');
select lives_ok(
  $$select public.submit_admin_role_request('Ci riprovo')$$,
  'a member can ask again after a request was dismissed'
);

reset role;

select is(
  (select count(*)::int from public.admin_role_requests),
  1,
  'one row per requester is kept, with the latest note'
);

select is(
  (select status from public.admin_role_requests
    where requester_id = '81111111-1111-1111-1111-111111111111'),
  'pending',
  'a new request reopens the row'
);

select * from finish();
rollback;
