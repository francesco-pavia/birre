-- Public member profile view: shared data only, no email or ledger (pgTAP).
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
   'authenticated', 'authenticated', 'creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'removed@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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

insert into public.profiles (id, display_name, nickname, bio)
values
  ('11111111-1111-1111-1111-111111111111', 'Alice', 'Ally', 'Birre e montagne'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno', null, null),
  ('33333333-3333-3333-3333-333333333333', 'Carla', null, null);

insert into public.memberships (user_id, role, status, removed_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', null),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', null),
  ('33333333-3333-3333-3333-333333333333', 'member', 'removed', now());

select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.get_member_profile('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'an outsider cannot inspect profiles'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  public.get_member_profile('11111111-1111-1111-1111-111111111111') ->> 'displayName',
  'Alice',
  'a member can inspect a group member profile'
);

select is(
  public.get_member_profile('11111111-1111-1111-1111-111111111111') ->> 'nickname',
  'Ally',
  'the nickname is shared'
);

select ok(
  not (public.get_member_profile('11111111-1111-1111-1111-111111111111') ? 'email'),
  'email is never returned'
);

select ok(
  not (public.get_member_profile('11111111-1111-1111-1111-111111111111') ? 'transactions'),
  'the private ledger is never returned'
);

select throws_ok(
  $$select public.get_member_profile('33333333-3333-3333-3333-333333333333')$$,
  '42501', null, 'a removed member profile is not inspectable'
);

select * from finish();
rollback;
