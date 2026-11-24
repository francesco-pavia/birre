-- Event QR check-in.
--
-- One shared code per event, visible only to the organizer and administrators.
-- Members scan the QR (or type the short code) while the event is happening and
-- receive 25 Birre once. All writes go through a security-definer function.

alter type public.point_reason add value if not exists 'event_checkin';
alter type public.point_reason add value if not exists 'event_checkin_organizer';

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.event_checkin_codes (
  event_id uuid primary key references public.events (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create table public.event_checkins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create index event_checkins_user_idx on public.event_checkins (user_id);

-- Give existing events a code too.
insert into public.event_checkin_codes (event_id)
select id from public.events
on conflict (event_id) do nothing;

-- ---------------------------------------------------------------------------
-- Keep one code per new event
-- ---------------------------------------------------------------------------

create or replace function private.ensure_event_checkin_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_checkin_codes (event_id) values (new.id)
  on conflict (event_id) do nothing;
  return new;
end;
$$;

revoke all on function private.ensure_event_checkin_code() from public;
grant execute on function private.ensure_event_checkin_code() to authenticated, service_role;

create trigger events_checkin_code
  after insert on public.events
  for each row execute function private.ensure_event_checkin_code();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.event_checkin_codes enable row level security;
alter table public.event_checkins enable row level security;

revoke all on table public.event_checkin_codes from anon, authenticated;
revoke all on table public.event_checkins from anon, authenticated;
grant select on table public.event_checkins to authenticated;

-- Attendance is group-visible, like RSVPs, for events everybody can see.
create policy event_checkins_select_members on public.event_checkins
  for select
  to authenticated
  using (
    (select private.is_active_member())
    and (select private.event_is_visible(event_id))
  );

-- ---------------------------------------------------------------------------
-- Organizer-facing code
-- ---------------------------------------------------------------------------

create or replace function public.get_event_checkin_code(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organizer_id uuid;
  v_code text;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select e.organizer_id into v_organizer_id
  from public.events e
  where e.id = p_event_id and e.cancelled_at is null;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  if v_organizer_id <> (select auth.uid()) and not private.is_admin() then
    raise exception 'Organizer required' using errcode = '42501';
  end if;

  select c.code into v_code
  from public.event_checkin_codes c
  where c.event_id = p_event_id;

  return jsonb_build_object(
    'code', v_code,
    'shortCode', upper(substring(v_code from 1 for 6))
  );
end;
$$;

revoke all on function public.get_event_checkin_code(uuid) from public;
grant execute on function public.get_event_checkin_code(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Check-in and reward
-- ---------------------------------------------------------------------------

create or replace function public.check_in_to_event(p_event_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_ends_at timestamptz;
  v_checkin_id uuid;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select * into v_event
  from public.events e
  where e.id = p_event_id and e.cancelled_at is null;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;

  if p_code is null or not exists (
    select 1
    from public.event_checkin_codes c
    where c.event_id = p_event_id
      and (c.code = p_code or upper(substring(c.code from 1 for 6)) = upper(btrim(p_code)))
  ) then
    raise exception 'Codice non valido' using errcode = '22023';
  end if;

  v_ends_at := coalesce(v_event.ends_at, v_event.starts_at + interval '2 hours');
  if now() < v_event.starts_at or now() > v_ends_at then
    raise exception 'Check-in non disponibile' using errcode = '22023';
  end if;

  insert into public.event_checkins (event_id, user_id)
  values (p_event_id, (select auth.uid()))
  on conflict (event_id, user_id) do nothing;

  if found then
    select id into v_checkin_id
    from public.event_checkins
    where event_id = p_event_id and user_id = (select auth.uid());

    perform private.record_point(
      (select auth.uid()),
      25,
      'event_checkin',
      v_checkin_id,
      'Check-in: ' || v_event.title,
      (select auth.uid())
    );

    -- The organizer earns 10 Birre for each member who checks in.
    perform private.record_point(
      v_event.organizer_id,
      10,
      'event_checkin_organizer',
      v_checkin_id,
      'Check-in di un membro: ' || v_event.title,
      (select auth.uid())
    );

    return jsonb_build_object(
      'checked_in', true,
      'reward', 25,
      'organizer_reward', 10,
      'already', false
    );
  end if;

  return jsonb_build_object('checked_in', true, 'reward', 0, 'already', true);
end;
$$;

revoke all on function public.check_in_to_event(uuid, text) from public;
grant execute on function public.check_in_to_event(uuid, text) to authenticated;
