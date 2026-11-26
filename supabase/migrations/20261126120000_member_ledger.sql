-- Birre Calde — recent movements on another member's group profile
--
-- Decision (26 November 2026): active members can see the latest five Birre
-- movements, including notes, on any active member's group profile. The complete
-- ledger stays owner-only; direct client reads remain blocked by RLS, so this
-- grants only a bounded, active-member-scoped read through a trusted function.

create or replace function public.get_member_ledger(p_user_id uuid, p_limit integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
begin
  if v_viewer is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.memberships membership
    where membership.user_id = p_user_id
      and membership.status = 'active'
  ) then
    raise exception 'Profile not available' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', movement.id,
        'amount', movement.amount,
        'reason', movement.reason::text,
        'note', movement.note,
        'createdAt', movement.created_at
      )
      order by movement.created_at desc, movement.id desc
    )
    from (
      select transaction.id,
             transaction.amount,
             transaction.reason,
             transaction.note,
             transaction.created_at
      from public.point_transactions transaction
      where transaction.user_id = p_user_id
      order by transaction.created_at desc, transaction.id desc
      limit least(greatest(coalesce(p_limit, 5), 1), 5)
    ) movement
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_member_ledger(uuid, integer) from public;
grant execute on function public.get_member_ledger(uuid, integer) to authenticated;
