-- Invitation pruning: closed invitations lose email and live token hash (pgTAP).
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
   now(), now(), null, null, null, null, null, null);

insert into public.invitations (kind, email, token_hash, created_by)
values
  ('individual', 'invitee@example.com', repeat('a', 64), '11111111-1111-1111-1111-111111111111'),
  ('individual', 'revoked@example.com', repeat('b', 64), '11111111-1111-1111-1111-111111111111'),
  ('shared', null, repeat('c', 64), '11111111-1111-1111-1111-111111111111');

update public.invitations
set redeemed_at = now(),
    redeemed_by = '22222222-2222-2222-2222-222222222222'
where token_hash = repeat('a', 64);

select is(
  (select email from public.invitations where redeemed_at is not null),
  null,
  'a redeemed invitation drops the invitee email'
);

select ok(
  (select token_hash <> repeat('a', 64)
    from public.invitations
    where redeemed_at is not null),
  'the redeemed token hash is replaced'
);

select is(
  (select email from public.invitations where token_hash = repeat('b', 64)),
  'revoked@example.com',
  'an open invitation keeps its email'
);

update public.invitations
set revoked_at = now(),
    revoked_by = '11111111-1111-1111-1111-111111111111'
where token_hash = repeat('b', 64);

select is(
  (select email from public.invitations where revoked_at is not null),
  null,
  'a revoked invitation drops the email'
);

select is(
  (select count(*)::int from public.invitations
    where token_hash ~ '^[0-9a-f]{64}$'),
  3,
  'every token hash still satisfies the format constraint'
);

select is(
  (select email from public.invitations where token_hash = repeat('c', 64)),
  null,
  'a shared link is unaffected'
);

select * from finish();
rollback;
