-- Fix profiles_select: it checked only the target profile's membership and
-- never the requester's, so any authenticated user -- including one with no
-- invitation -- could read the profiles of all active members.
--
-- The intended rule (see the comment above the policy in
-- 20261118090000_identity_core.sql) is: a member sees their own row, an
-- Administrator sees every row including removed members, and an active member
-- sees the rows of other active members only.

drop policy if exists profiles_select on public.profiles;

create policy profiles_select on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
    or (
      (select private.is_active_member())
      and (select private.is_active_member_profile(id))
    )
  );
