-- Cronache di Birre: scheduled demo drafts, visibility and publish rights (pgTAP).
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
   'authenticated', 'authenticated', 'admin@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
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
  ('11111111-1111-1111-1111-111111111111', 'Admin'),
  ('22222222-2222-2222-2222-222222222222', 'Member');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'admin', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active');

select ok(
  exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'cronache'),
  'the cronache table exists'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.cronache'::regclass),
  'row level security is enabled on cronache'
);

select ok(
  not has_table_privilege('authenticated', 'public.cronache', 'INSERT')
  and not has_table_privilege('authenticated', 'public.cronache', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.cronache', 'DELETE'),
  'members cannot write cronache rows directly'
);

select ok(
  exists (
    select 1 from pg_proc
    where proname = 'ensure_cronache_draft' and pronamespace = 'private'::regnamespace
  ),
  'the scheduled draft generator exists'
);

select ok(
  exists (
    select 1 from pg_tables
    where schemaname = 'public' and tablename = 'cronache_delivery_config'
  ),
  'the AI delivery config table exists'
);

-- Monday 12:00 CET. The guard must create the just-finished week only once.
select lives_ok(
  $$select private.ensure_cronache_draft('2026-12-07 12:00:00+01'::timestamptz)$$,
  'a Monday noon run creates a draft'
);

select is(
  (select count(*)::int from public.cronache where week_start = '2026-11-30'),
  1,
  'the draft covers the week ending on that Monday'
);

select is(
  (select status || '/' || generator from public.cronache where week_start = '2026-11-30'),
  'draft/stub',
  'the scheduled draft is a stub awaiting review'
);

select lives_ok(
  $$select private.ensure_cronache_draft('2026-12-07 12:01:00+01'::timestamptz)$$,
  'a repeated run inside the guard is safe'
);

select is(
  (select count(*)::int from public.cronache),
  1,
  'the same week is never duplicated'
);

select lives_ok(
  $$select private.ensure_cronache_draft('2026-12-07 13:00:00+01'::timestamptz)$$,
  'a run outside noon does nothing'
);

select is(
  (select count(*)::int from public.cronache),
  1,
  'no extra draft is created outside the guard'
);

-- A previously published journal lets us check member visibility.
insert into public.cronache (
  week_start, status, generator, content, published_at, published_by
)
values (
  '2026-11-23', 'published', 'stub', 'Cronaca pubblicata',
  now(), '11111111-1111-1111-1111-111111111111'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.cronache),
  1,
  'a member sees published journals but not drafts'
);

select throws_ok(
  $$insert into public.cronache (week_start, content) values ('2026-11-16', 'test')$$,
  '42501',
  null,
  'a member cannot insert a journal'
);

select throws_ok(
  $$select public.publish_cronache('2026-11-30')$$,
  'P0001',
  null,
  'a member cannot publish a journal'
);

select public.test_claims('11111111-1111-1111-1111-111111111111', 'admin@example.com');

select is(
  (select count(*)::int from public.cronache),
  2,
  'an administrator sees drafts as well as published journals'
);

select lives_ok(
  $$select public.publish_cronache('2026-11-30')$$,
  'an administrator can publish a draft'
);

select is(
  (select status from public.cronache where week_start = '2026-11-30'),
  'published',
  'the draft becomes published'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');

select is(
  (select count(*)::int from public.cronache),
  2,
  'the published journal becomes visible to members'
);

select public.test_claims('11111111-1111-1111-1111-111111111111', 'admin@example.com');

select is(
  (select public.remove_demo_cronache()),
  2,
  'the demo cleanup removes stub journals only'
);

select is(
  (select count(*)::int from public.cronache),
  0,
  'no demo journals remain after the switch to AI'
);

select * from finish();
rollback;
