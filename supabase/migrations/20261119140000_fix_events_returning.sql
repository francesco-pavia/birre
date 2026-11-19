-- Birre Calde — fix the events policies after the first deploy
--
-- 20261119130000 reached production before the RETURNING problem was found, and
-- an applied migration is immutable. The corrections therefore live here; a
-- database created from the current repository runs 20261119130000 and then
-- this file, reaching the same final state as production.
--
-- PostgreSQL checks the new row against the SELECT policy whenever a statement
-- has a RETURNING clause. The original events policy called a STABLE function
-- that reads events, so it could not see the row being inserted and rejected
-- legitimate inserts. Visibility is now expressed on the row itself.
--
-- Cancelling is a soft delete, and a direct UPDATE ... SET cancelled_at would
-- fail the same check because the new row is hidden. It goes through
-- public.cancel_event(), and clients can no longer write cancelled_at.

alter policy events_select_members on public.events
  using (
    (select private.is_active_member())
    and cancelled_at is null
    and coalesce(ends_at, starts_at) >= now() - interval '30 days'
  );

alter policy events_update_organizer on public.events
  using (
    (select private.is_active_member())
    and organizer_id = (select auth.uid())
    and cancelled_at is null
    and coalesce(ends_at, starts_at) >= now() - interval '30 days'
  );

-- Replace the table-level UPDATE grant with the editable columns. On a fresh
-- database the revoke is a no-op and the grant already has this shape.
revoke update on table public.events from authenticated;
grant update (title, description, location, starts_at, ends_at)
  on table public.events to authenticated;

create or replace function public.cancel_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if not private.is_active_member() then
    raise exception 'Active member required' using errcode = '42501';
  end if;

  update public.events
  set cancelled_at = now(),
      updated_at = now()
  where id = p_event_id
    and organizer_id = v_actor;

  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.cancel_event(uuid) from public;
grant execute on function public.cancel_event(uuid) to authenticated;
