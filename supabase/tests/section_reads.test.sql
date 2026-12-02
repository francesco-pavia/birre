-- Private read markers for in-app section badges (pgTAP).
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
   'authenticated', 'authenticated', 'reader@example.com', '', now(),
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
  ('11111111-1111-1111-1111-111111111111', 'Reader'),
  ('22222222-2222-2222-2222-222222222222', 'Other');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'member', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active');

select public.test_claims('11111111-1111-1111-1111-111111111111', 'reader@example.com');
set local role authenticated;

select lives_ok(
  $$insert into public.section_reads (user_id, section) values ('11111111-1111-1111-1111-111111111111', 'events')$$,
  'a member can store their own read marker'
);

select lives_ok(
  $$insert into public.section_reads (user_id, section) values ('11111111-1111-1111-1111-111111111111', 'cronache')$$,
  'a member can track when they last opened the Cronache archive'
);

select throws_ok(
  $$insert into public.section_reads (user_id, section) values ('22222222-2222-2222-2222-222222222222', 'events')$$,
  '42501', null,
  'a member cannot write a read marker for somebody else'
);

select is(
  (select count(*)::int from public.section_reads
   where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'a member cannot see another member''s read marker'
);

select lives_ok(
  $$update public.section_reads set read_at = now() where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'a member can update their own read marker'
);

reset role;

select * from finish();
rollback;
