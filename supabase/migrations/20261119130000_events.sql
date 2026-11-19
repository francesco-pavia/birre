-- Birre Calde — events and RSVPs
--
-- Every active member can create an event and becomes its organizer. Only the
-- organizer can edit or cancel it. RSVPs are one row per member and event.
--
-- Visibility model:
--   * Active members only.
--   * Cancelled events are hidden from everyone (soft delete, audit preserved).
--   * Past events stay readable for 30 days after they end, then disappear.
--   * An RSVP can be created or changed until the event ends.

create type public.rsvp_status as enum ('going', 'maybe', 'cant_go');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null,
  description text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_title_length check (
    char_length(btrim(title)) between 1 and 120
  ),
  constraint events_description_length check (
    description is null or char_length(description) <= 2000
  ),
  constraint events_location_length check (
    location is null or char_length(btrim(location)) between 1 and 200
  ),
  constraint events_time_order check (
    ends_at is null or ends_at >= starts_at
  )
);

create index events_starts_at_idx on public.events (starts_at);
create index events_organizer_idx on public.events (organizer_id);

create table public.event_responses (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  status public.rsvp_status not null,
  responded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_responses_user_idx on public.event_responses (user_id);

create trigger events_set_updated_at
  before update on public.events
  for each row execute function private.set_updated_at();

create trigger event_responses_set_updated_at
  before update on public.event_responses
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Visibility helpers
-- ---------------------------------------------------------------------------

-- An event is readable while it is not cancelled and, once it has ended, for
-- 30 days. Active membership is checked separately by each policy.
create or replace function private.event_is_visible(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.cancelled_at is null
      and coalesce(e.ends_at, e.starts_at) >= now() - interval '30 days'
  );
$$;

revoke all on function private.event_is_visible(uuid) from public;
grant execute on function private.event_is_visible(uuid) to authenticated, service_role;

-- RSVPs remain editable until the event ends (or its end date, for trips).
create or replace function private.event_accepts_rsvp(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.cancelled_at is null
      and coalesce(e.ends_at, e.starts_at) >= now()
  );
$$;

revoke all on function private.event_accepts_rsvp(uuid) from public;
grant execute on function private.event_accepts_rsvp(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.events enable row level security;
alter table public.event_responses enable row level security;

revoke all on table public.events from anon, authenticated;
revoke all on table public.event_responses from anon, authenticated;

grant select, insert, update on table public.events to authenticated;
grant select, insert, update, delete on table public.event_responses to authenticated;

-- Events: active members read visible events; any active member can create one
-- and becomes its organizer; only the organizer can edit or cancel it.
create policy events_select_members on public.events
  for select
  to authenticated
  using (
    (select private.is_active_member())
    and (select private.event_is_visible(id))
  );

create policy events_insert_members on public.events
  for insert
  to authenticated
  with check (
    (select private.is_active_member())
    and organizer_id = (select auth.uid())
    and cancelled_at is null
  );

create policy events_update_organizer on public.events
  for update
  to authenticated
  using (
    (select private.is_active_member())
    and organizer_id = (select auth.uid())
    and (select private.event_is_visible(id))
  )
  with check (
    organizer_id = (select auth.uid())
  );

-- Responses: visible when the parent event is visible. A member writes only
-- their own row, and only while the event is still accepting answers.
create policy event_responses_select_members on public.event_responses
  for select
  to authenticated
  using (
    (select private.is_active_member())
    and (select private.event_is_visible(event_id))
  );

create policy event_responses_insert_own on public.event_responses
  for insert
  to authenticated
  with check (
    (select private.is_active_member())
    and user_id = (select auth.uid())
    and (select private.event_accepts_rsvp(event_id))
  );

create policy event_responses_update_own on public.event_responses
  for update
  to authenticated
  using (
    (select private.is_active_member())
    and user_id = (select auth.uid())
    and (select private.event_accepts_rsvp(event_id))
  )
  with check (
    user_id = (select auth.uid())
    and (select private.event_accepts_rsvp(event_id))
  );

create policy event_responses_delete_own on public.event_responses
  for delete
  to authenticated
  using (
    (select private.is_active_member())
    and user_id = (select auth.uid())
    and (select private.event_accepts_rsvp(event_id))
  );
