-- Identity and RLS policy tests (pgTAP).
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
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  email_change_token_current,
  reauthentication_token
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'creator@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'admin@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'member@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'outsider@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '55555555-5555-5555-5555-555555555555',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'invitee@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '66666666-6666-6666-6666-666666666666',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'invitee2@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  ),
  (
    '77777777-7777-7777-7777-777777777777',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'invitee3@example.com',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    null, null, null, null, null, null
  );

-- Helper used only inside this test transaction.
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

-- Bootstrap the Creator through the service-role-only function. The test runs
-- as the postgres owner, which can execute it.
select public.bootstrap_creator(
  '11111111-1111-1111-1111-111111111111',
  'Creator',
  'Fondatore del gruppo'
);

insert into public.profiles (id, display_name)
values
  ('22222222-2222-2222-2222-222222222222', 'Admin'),
  ('33333333-3333-3333-3333-333333333333', 'Member');

insert into public.memberships (user_id, role)
values
  ('22222222-2222-2222-2222-222222222222', 'admin'),
  ('33333333-3333-3333-3333-333333333333', 'member');

-- Known raw tokens: 64 lowercase hex characters.
insert into public.invitations (kind, email, token_hash, created_by)
values
  (
    'individual',
    'invitee@example.com',
    encode(digest(repeat('a', 64), 'sha256'), 'hex'),
    '11111111-1111-1111-1111-111111111111'
  ),
  (
    'shared',
    null,
    encode(digest(repeat('b', 64), 'sha256'), 'hex'),
    '11111111-1111-1111-1111-111111111111'
  ),
  (
    'shared',
    null,
    encode(digest(repeat('c', 64), 'sha256'), 'hex'),
    '11111111-1111-1111-1111-111111111111'
  );

update public.invitations
set revoked_at = now(),
    revoked_by = '11111111-1111-1111-1111-111111111111'
where token_hash = encode(digest(repeat('c', 64), 'sha256'), 'hex');

-- Keep ids and the original hashes before pruning replaces them. Session-level
-- settings survive the role switches below.
select set_config(
  'test.direct_invitation_id',
  (select id::text from public.invitations
   where token_hash = encode(digest(repeat('a', 64), 'sha256'), 'hex')),
  false
);
select set_config(
  'test.direct_hash_before',
  encode(digest(repeat('a', 64), 'sha256'), 'hex'),
  false
);
select set_config(
  'test.revoked_invitation_id',
  (select id::text from public.invitations where revoked_at is not null),
  false
);
select set_config(
  'test.revoked_hash_before',
  encode(digest(repeat('c', 64), 'sha256'), 'hex'),
  false
);

select is(
  (select count(*)::int from public.memberships where role = 'creator'),
  1,
  'exactly one Creator exists'
);

-- ---------------------------------------------------------------------------
-- Outsider (authenticated but no invitation)
-- ---------------------------------------------------------------------------

select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.group_settings),
  0,
  'an outsider cannot read group settings'
);

select is(
  (select count(*)::int from public.memberships),
  0,
  'an outsider cannot read memberships'
);

select is(
  (select count(*)::int from public.invitations),
  0,
  'an outsider cannot read invitations'
);

select is(
  (select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  0,
  'an outsider cannot read member profiles'
);

select throws_ok(
  $$insert into public.memberships (user_id) values ('44444444-4444-4444-4444-444444444444')$$,
  '42501',
  null,
  'an outsider cannot insert a membership'
);

select throws_ok(
  $$update public.memberships set role = 'member' where user_id = '44444444-4444-4444-4444-444444444444'$$,
  '42501',
  null,
  'a client cannot update memberships directly'
);

with updated as (
  update public.group_settings set group_name = 'Hacked' returning 1
)
select is(
  (select count(*)::int from updated),
  0,
  'an outsider cannot update group settings'
);

select throws_ok(
  $$select public.create_shared_invitation()$$,
  '42501',
  null,
  'an outsider cannot create invitations'
);

reset role;

-- ---------------------------------------------------------------------------
-- Member
-- ---------------------------------------------------------------------------

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.group_settings),
  1,
  'a member can read group settings'
);

select is(
  (select count(*)::int from public.memberships where status = 'active'),
  3,
  'a member can read active memberships'
);

select is(
  (select count(*)::int from public.profiles),
  3,
  'a member can read member profiles'
);

select throws_ok(
  $$update public.memberships set role = 'admin' where user_id = '33333333-3333-3333-3333-333333333333'$$,
  '42501',
  null,
  'a member cannot update their own role'
);

select throws_ok(
  $$select public.set_member_role('22222222-2222-2222-2222-222222222222', 'member')$$,
  '42501',
  null,
  'a member cannot change roles'
);

select throws_ok(
  $$select public.create_shared_invitation()$$,
  '42501',
  null,
  'a member cannot create invitations'
);

select throws_ok(
  $$select public.bootstrap_creator('33333333-3333-3333-3333-333333333333', 'Hacker', null)$$,
  '42501',
  null,
  'a member cannot bootstrap a Creator'
);

with updated as (
  update public.profiles set bio = 'Hacked' where id = '11111111-1111-1111-1111-111111111111' returning 1
)
select is(
  (select count(*)::int from updated),
  0,
  'a member cannot update another member profile'
);

with updated as (
  update public.profiles set bio = 'La mia bio' where id = '33333333-3333-3333-3333-333333333333' returning 1
)
select is(
  (select count(*)::int from updated),
  1,
  'a member can update their own profile'
);

reset role;

-- ---------------------------------------------------------------------------
-- Creator and Administrator boundaries
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select matches(
  public.create_individual_invitation('another@example.com'),
  '^[0-9a-f]{64}$',
  'the Creator creates an individual invitation and receives a raw token'
);

select matches(
  public.create_shared_invitation(),
  '^[0-9a-f]{64}$',
  'the Creator creates a shared invitation and receives a raw token'
);

select throws_ok(
  $$select public.set_member_role('11111111-1111-1111-1111-111111111111', 'admin')$$,
  '42501',
  'The Creator cannot change their own role',
  'the Creator cannot change their own role'
);

select throws_ok(
  $$select public.set_member_role('33333333-3333-3333-3333-333333333333', 'creator')$$,
  '22023',
  'Role must be admin or member',
  'the Creator role cannot be assigned through set_member_role'
);

select lives_ok(
  $$select public.set_member_role('22222222-2222-2222-2222-222222222222', 'member')$$,
  'the Creator can revoke Administrator privileges'
);

select is(
  (select role::text from public.memberships where user_id = '22222222-2222-2222-2222-222222222222'),
  'member',
  'the revoked Administrator becomes a Member'
);

select lives_ok(
  $$select public.set_member_role('22222222-2222-2222-2222-222222222222', 'admin')$$,
  'the Creator can grant Administrator privileges'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'admin@example.com');
set local role authenticated;

select throws_ok(
  $$select public.set_member_role('33333333-3333-3333-3333-333333333333', 'admin')$$,
  '42501',
  'Only the Creator can change roles',
  'an Administrator cannot grant Administrator privileges'
);

with updated as (
  update public.group_settings set group_name = 'Birre Calde Test' returning 1
)
select is(
  (select count(*)::int from updated),
  1,
  'an Administrator can update group settings'
);

select throws_ok(
  $$select public.remove_member('11111111-1111-1111-1111-111111111111')$$,
  '42501',
  'The Creator cannot be removed',
  'an Administrator cannot remove the Creator'
);

select throws_ok(
  $$select public.remove_member('22222222-2222-2222-2222-222222222222')$$,
  '42501',
  'Cannot remove yourself',
  'an Administrator cannot remove themselves'
);

reset role;

-- ---------------------------------------------------------------------------
-- Invitations and onboarding
-- ---------------------------------------------------------------------------

-- Wrong email for a direct invitation.
select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.complete_onboarding(repeat('a', 64), 'Outsider', null)$$,
  '42501',
  'Invitation email mismatch',
  'a direct invitation is bound to the invitee email'
);

reset role;

-- Correct invitee joins with a direct invitation.
select public.test_claims('55555555-5555-5555-5555-555555555555', 'invitee@example.com');
set local role authenticated;

select is(
  public.complete_onboarding(repeat('a', 64), 'Invitee', 'Ciao a tutti'),
  'joined',
  'the invited email can redeem a direct invitation'
);

select is(
  (select display_name from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  'Invitee',
  'onboarding creates the profile'
);

select is(
  (select role::text from public.memberships where user_id = '55555555-5555-5555-5555-555555555555'),
  'member',
  'onboarding creates an active Member membership'
);

reset role;

select is(
  (select count(*)::int from public.invitation_redemptions where user_id = '55555555-5555-5555-5555-555555555555'),
  1,
  'the redemption is recorded'
);

select is(
  (select redeemed_by from public.invitations
    where id = current_setting('test.direct_invitation_id')::uuid),
  '55555555-5555-5555-5555-555555555555'::uuid,
  'the direct invitation is marked as redeemed'
);

select is(
  (select email from public.invitations
    where id = current_setting('test.direct_invitation_id')::uuid),
  null,
  'a redeemed invitation clears the invitee email'
);

select ok(
  (select token_hash <> current_setting('test.direct_hash_before')
    from public.invitations
    where id = current_setting('test.direct_invitation_id')::uuid),
  'a redeemed invitation replaces its live token hash'
);

-- A direct invitation cannot be used twice.
update public.memberships
set status = 'removed',
    removed_at = now(),
    removed_by = '11111111-1111-1111-1111-111111111111'
where user_id = '55555555-5555-5555-5555-555555555555';

select public.test_claims('55555555-5555-5555-5555-555555555555', 'invitee@example.com');
set local role authenticated;

select throws_ok(
  $$select public.complete_onboarding(repeat('a', 64), 'Invitee', null)$$,
  'P0002',
  'Invitation not found',
  'a redeemed invitation no longer resolves by its original token'
);

reset role;

-- A removed member's profile is hidden from members but visible to admins.
select public.test_claims('33333333-3333-3333-3333-333333333333', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  0,
  'an active member cannot read the profile of a removed member'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'admin@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  1,
  'an Administrator can read the profile of a removed member'
);

reset role;

-- Shared invitations are reusable.
select public.test_claims('66666666-6666-6666-6666-666666666666', 'invitee2@example.com');
set local role authenticated;

select is(
  public.complete_onboarding(repeat('b', 64), 'Invitee Due', null),
  'joined',
  'a shared invitation admits the first member'
);

select is(
  public.complete_onboarding(repeat('b', 64), 'Invitee Due', null),
  'already_member',
  'an active member onboarding again is idempotent'
);

reset role;

select public.test_claims('77777777-7777-7777-7777-777777777777', 'invitee3@example.com');
set local role authenticated;

select is(
  public.complete_onboarding(repeat('b', 64), 'Invitee Tre', null),
  'joined',
  'a shared invitation admits a second member'
);

reset role;

-- Revoked invitations are rejected.
select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.complete_onboarding(repeat('c', 64), 'Outsider', null)$$,
  'P0002',
  'Invitation not found',
  'a revoked invitation no longer resolves by its original token'
);

reset role;

select is(
  (select email from public.invitations
    where id = current_setting('test.revoked_invitation_id')::uuid),
  null,
  'a revoked invitation clears its email'
);

select ok(
  (select token_hash <> current_setting('test.revoked_hash_before')
    from public.invitations
    where id = current_setting('test.revoked_invitation_id')::uuid),
  'a revoked invitation replaces its live token hash'
);

-- Invitation tokens are never stored in plain text.
select is(
  (select count(*)::int from public.invitations where token_hash = repeat('b', 64)),
  0,
  'raw invitation tokens are not stored'
);

-- The single-Creator invariant holds at the database level.
select throws_ok(
  $$insert into public.memberships (user_id, role) values ('44444444-4444-4444-4444-444444444444', 'creator')$$,
  '23505',
  null,
  'a second Creator cannot be inserted'
);

select * from finish();
rollback;
