-- Birre Calde — identity core
--
-- One private group, passwordless Supabase Auth identities, exactly one
-- Creator, active memberships, and administrator-issued invitations.
--
-- Security model:
--   * RLS is enabled on every table and no client role can write memberships
--     or invitations directly.
--   * Privileged workflows run through SECURITY DEFINER functions that check
--     auth.uid(), the caller's active membership, and (where needed) the
--     Creator role before touching data.
--   * Invitation tokens are 32 random bytes. Only their SHA-256 hash is stored.
--   * The first Creator is bootstrapped by the server after it verifies the
--     authenticated email against the server-only CREATOR_EMAIL variable. The
--     bootstrap function is executable only by service_role.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.member_role as enum ('creator', 'admin', 'member');
create type public.membership_status as enum ('active', 'removed');
create type public.invitation_kind as enum ('individual', 'shared');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  nickname text,
  bio text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (
    char_length(btrim(display_name)) between 1 and 50
  ),
  constraint profiles_nickname_length check (
    nickname is null or char_length(btrim(nickname)) between 1 and 30
  ),
  constraint profiles_bio_length check (
    bio is null or char_length(bio) <= 500
  )
);

create table public.group_settings (
  id boolean primary key default true,
  group_name text not null default 'Birre Calde',
  timezone text not null default 'Europe/Rome',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint group_settings_singleton check (id),
  constraint group_settings_name_length check (
    char_length(btrim(group_name)) between 1 and 60
  ),
  constraint group_settings_timezone check (timezone = 'Europe/Rome')
);

insert into public.group_settings (id) values (true);

create table public.memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  status public.membership_status not null default 'active',
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint memberships_removed_state check (
    (status = 'active' and removed_at is null and removed_by is null)
    or (status = 'removed' and removed_at is not null)
  )
);

-- Partial unique index implementing the single-Creator invariant.
create unique index memberships_single_creator_idx
  on public.memberships (role)
  where role = 'creator';

create index memberships_status_idx on public.memberships (status);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  kind public.invitation_kind not null,
  email text,
  token_hash text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  constraint invitations_kind_email check (
    (kind = 'individual' and email is not null and email = lower(email))
    or (kind = 'shared' and email is null)
  ),
  constraint invitations_email_format check (
    email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  constraint invitations_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint invitations_redemption_state check (
    (redeemed_at is null and redeemed_by is null)
    or (redeemed_at is not null and redeemed_by is not null)
  ),
  constraint invitations_revocation_state check (
    (revoked_at is null and revoked_by is null)
    or (revoked_at is not null and revoked_by is not null)
  )
);

create index invitations_created_by_idx on public.invitations (created_by);
create index invitations_created_at_idx on public.invitations (created_at desc);

create table public.invitation_redemptions (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (invitation_id, user_id)
);

create index invitation_redemptions_user_idx
  on public.invitation_redemptions (user_id);

-- ---------------------------------------------------------------------------
-- private schema: authorization helpers and triggers
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public;
grant execute on function private.set_updated_at() to authenticated, service_role;

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

revoke all on function private.is_active_member() from public;
grant execute on function private.is_active_member() to authenticated, service_role;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role in ('creator', 'admin')
  );
$$;

revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated, service_role;

create or replace function private.is_creator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = 'creator'
  );
$$;

revoke all on function private.is_creator() from public;
grant execute on function private.is_creator() to authenticated, service_role;

create or replace function private.is_active_member_profile(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = p_user_id
      and m.status = 'active'
  );
$$;

revoke all on function private.is_active_member_profile(uuid) from public;
grant execute on function private.is_active_member_profile(uuid) to authenticated, service_role;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger group_settings_set_updated_at
  before update on public.group_settings
  for each row execute function private.set_updated_at();

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

-- RLS is enabled on every table. It is intentionally not FORCEd: the
-- SECURITY DEFINER authorization helpers are owned by the migration role and
-- must be able to read memberships to evaluate policies.
alter table public.profiles enable row level security;
alter table public.group_settings enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.invitation_redemptions enable row level security;

-- Table privileges: start from nothing for client roles, then add the minimum.
revoke all on table public.profiles from anon, authenticated;
revoke all on table public.group_settings from anon, authenticated;
revoke all on table public.memberships from anon, authenticated;
revoke all on table public.invitations from anon, authenticated;
revoke all on table public.invitation_redemptions from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select, update on table public.group_settings to authenticated;
grant select on table public.memberships to authenticated;
grant select on table public.invitations to authenticated;
grant select on table public.invitation_redemptions to authenticated;

-- Profiles: own row always; administrators see every profile; active members
-- see only the profiles of other active members (never removed members).
create policy profiles_select on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
    or (select private.is_active_member_profile(id))
  );

create policy profiles_insert_own on public.profiles
  for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Group settings: readable by active members, editable by administrators.
create policy group_settings_select on public.group_settings
  for select
  to authenticated
  using ((select private.is_active_member()));

create policy group_settings_update on public.group_settings
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Memberships: a member sees active memberships; administrators see all;
-- everyone can always see their own row.
create policy memberships_select on public.memberships
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_admin())
    or (status = 'active' and (select private.is_active_member()))
  );

-- Invitations and redemptions are visible only to administrators.
create policy invitations_select_admin on public.invitations
  for select
  to authenticated
  using ((select private.is_admin()));

create policy invitation_redemptions_select_admin on public.invitation_redemptions
  for select
  to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------

create or replace function public.complete_onboarding(
  p_invitation_token text,
  p_display_name text,
  p_bio text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email text;
  v_invitation public.invitations%rowtype;
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_bio text := nullif(btrim(coalesce(p_bio, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if char_length(v_display_name) < 1 or char_length(v_display_name) > 50 then
    raise exception 'Display name must be between 1 and 50 characters'
      using errcode = '22023';
  end if;

  if v_bio is not null and char_length(v_bio) > 500 then
    raise exception 'Bio must be at most 500 characters' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.memberships m
    where m.user_id = v_user_id
      and m.status = 'active'
  ) then
    return 'already_member';
  end if;

  if p_invitation_token is null or char_length(p_invitation_token) = 0 then
    raise exception 'Invitation required' using errcode = '42501';
  end if;

  select *
  into v_invitation
  from public.invitations i
  where i.token_hash = encode(extensions.digest(p_invitation_token, 'sha256'), 'hex')
  for update;

  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;

  if v_invitation.revoked_at is not null then
    raise exception 'Invitation revoked' using errcode = '42501';
  end if;

  if v_invitation.kind = 'individual' then
    select lower(u.email)
    into v_email
    from auth.users u
    where u.id = v_user_id;

    if v_invitation.redeemed_at is not null then
      raise exception 'Invitation already used' using errcode = '23505';
    end if;

    if v_email is null or v_email <> v_invitation.email then
      raise exception 'Invitation email mismatch' using errcode = '42501';
    end if;
  end if;

  insert into public.profiles (id, display_name, bio)
  values (v_user_id, v_display_name, v_bio)
  on conflict (id) do update
    set display_name = excluded.display_name,
        bio = excluded.bio,
        updated_at = now();

  insert into public.memberships as m (user_id, role, status)
  values (v_user_id, 'member', 'active')
  on conflict (user_id) do update
    set role = 'member',
        status = 'active',
        joined_at = now(),
        removed_at = null,
        removed_by = null,
        updated_at = now()
    where m.status = 'removed';

  insert into public.invitation_redemptions (invitation_id, user_id)
  values (v_invitation.id, v_user_id)
  on conflict (invitation_id, user_id) do update
    set redeemed_at = now();

  if v_invitation.kind = 'individual' then
    update public.invitations
    set redeemed_at = now(),
        redeemed_by = v_user_id
    where id = v_invitation.id;
  end if;

  return 'joined';
end;
$$;

revoke all on function public.complete_onboarding(text, text, text) from public;
grant execute on function public.complete_onboarding(text, text, text) to authenticated;

-- Called only by the server with the service-role key, after it has verified
-- the authenticated email against CREATOR_EMAIL and confirmed no Creator
-- exists. Clients cannot execute this function.
create or replace function public.bootstrap_creator(
  p_user_id uuid,
  p_display_name text,
  p_bio text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_bio text := nullif(btrim(coalesce(p_bio, '')), '');
begin
  if p_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  if char_length(v_display_name) < 1 or char_length(v_display_name) > 50 then
    raise exception 'Display name must be between 1 and 50 characters'
      using errcode = '22023';
  end if;

  if v_bio is not null and char_length(v_bio) > 500 then
    raise exception 'Bio must be at most 500 characters' using errcode = '22023';
  end if;

  if exists (select 1 from public.memberships m where m.role = 'creator') then
    raise exception 'Creator already exists' using errcode = '23505';
  end if;

  if exists (
    select 1
    from public.memberships m
    where m.user_id = p_user_id
      and m.status = 'active'
  ) then
    raise exception 'User is already a member' using errcode = '23505';
  end if;

  insert into public.profiles (id, display_name, bio)
  values (p_user_id, v_display_name, v_bio)
  on conflict (id) do update
    set display_name = excluded.display_name,
        bio = excluded.bio,
        updated_at = now();

  insert into public.memberships as m (user_id, role, status)
  values (p_user_id, 'creator', 'active')
  on conflict (user_id) do update
    set role = 'creator',
        status = 'active',
        joined_at = now(),
        removed_at = null,
        removed_by = null,
        updated_at = now()
    where m.status = 'removed';
end;
$$;

revoke all on function public.bootstrap_creator(uuid, text, text) from public;
revoke all on function public.bootstrap_creator(uuid, text, text) from anon, authenticated;
grant execute on function public.bootstrap_creator(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Invitation management (administrators only)
-- ---------------------------------------------------------------------------

create or replace function public.create_individual_invitation(p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Valid email required' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.memberships m
    join auth.users u on u.id = m.user_id
    where lower(u.email) = v_email
      and m.status = 'active'
  ) then
    raise exception 'This email already belongs to a member' using errcode = '23505';
  end if;

  insert into public.invitations (kind, email, token_hash, created_by)
  values (
    'individual',
    v_email,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_actor
  );

  return v_token;
end;
$$;

revoke all on function public.create_individual_invitation(text) from public;
grant execute on function public.create_individual_invitation(text) to authenticated;

create or replace function public.create_shared_invitation()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  insert into public.invitations (kind, email, token_hash, created_by)
  values (
    'shared',
    null,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_actor
  );

  return v_token;
end;
$$;

revoke all on function public.create_shared_invitation() from public;
grant execute on function public.create_shared_invitation() to authenticated;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  update public.invitations
  set revoked_at = now(),
      revoked_by = v_actor
  where id = p_invitation_id
    and revoked_at is null;

  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.revoke_invitation(uuid) from public;
grant execute on function public.revoke_invitation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Role and membership management
-- ---------------------------------------------------------------------------

create or replace function public.set_member_role(
  p_user_id uuid,
  p_role public.member_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_target_role public.member_role;
begin
  if not private.is_creator() then
    raise exception 'Only the Creator can change roles' using errcode = '42501';
  end if;

  if p_user_id = v_actor then
    raise exception 'The Creator cannot change their own role' using errcode = '42501';
  end if;

  if p_role <> 'admin'::public.member_role and p_role <> 'member'::public.member_role then
    raise exception 'Role must be admin or member' using errcode = '22023';
  end if;

  select role
  into v_target_role
  from public.memberships
  where user_id = p_user_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  if v_target_role = 'creator' then
    raise exception 'The Creator role cannot be changed' using errcode = '42501';
  end if;

  update public.memberships
  set role = p_role,
      updated_at = now()
  where user_id = p_user_id;
end;
$$;

revoke all on function public.set_member_role(uuid, public.member_role) from public;
grant execute on function public.set_member_role(uuid, public.member_role) to authenticated;

create or replace function public.remove_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_target_role public.member_role;
begin
  if not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if p_user_id = v_actor then
    raise exception 'Cannot remove yourself' using errcode = '42501';
  end if;

  select role
  into v_target_role
  from public.memberships
  where user_id = p_user_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  if v_target_role = 'creator' then
    raise exception 'The Creator cannot be removed' using errcode = '42501';
  end if;

  if v_target_role = 'admin' and not private.is_creator() then
    raise exception 'Only the Creator can remove an Administrator' using errcode = '42501';
  end if;

  update public.memberships
  set status = 'removed',
      removed_at = now(),
      removed_by = v_actor,
      updated_at = now()
  where user_id = p_user_id;
end;
$$;

revoke all on function public.remove_member(uuid) from public;
grant execute on function public.remove_member(uuid) to authenticated;
