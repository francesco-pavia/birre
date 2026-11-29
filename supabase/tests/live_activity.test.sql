-- The shared live signal carries only a version counter, never private rows.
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
values (
  '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'creator@example.com', '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), null, null, null, null, null, null
);

insert into public.memberships (user_id, role, status)
values ('11111111-1111-1111-1111-111111111111', 'creator', 'active');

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

select set_config('test.tick_start', (select version::text from public.group_activity_tick), false);

update public.daily_pool_state set cycle = cycle + 1 where kind = 'poll';

select is(
  (select version from public.group_activity_tick),
  current_setting('test.tick_start')::bigint + 1,
  'a private-table mutation bumps the shared signal'
);

update public.group_settings set group_name = group_name where id = true;

select is(
  (select version from public.group_activity_tick),
  current_setting('test.tick_start')::bigint + 2,
  'a shared app mutation bumps the same signal'
);

insert into public.team_weeks (starts_at, ends_at)
values (now(), now() + interval '1 day')
on conflict (starts_at) do nothing;

select set_config('test.tick_before_noop', (select version::text from public.group_activity_tick), false);

insert into public.team_weeks (starts_at, ends_at)
values (now(), now() + interval '1 day')
on conflict (starts_at) do nothing;

select is(
  (select version from public.group_activity_tick),
  current_setting('test.tick_before_noop')::bigint,
  'a no-op conflict does not bump the signal and cannot cause a refresh loop'
);

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select version from public.group_activity_tick$$,
  'an active member can read the signal'
);

reset role;
set local role anon;

select throws_ok(
  $$select version from public.group_activity_tick$$,
  '42501', null,
  'anonymous users cannot read the signal'
);

reset role;

select * from finish();
rollback;
