-- Administrators (Creator and Administrators) may add or subtract Birre for
-- any active member, including themselves. Every adjustment is an auditable
-- ledger row attributed to the administrator.

alter type public.point_reason add value if not exists 'admin_adjustment';

create or replace function public.adjust_member_birre(
  p_user_id uuid,
  p_amount integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
begin
  if not private.is_active_member() or not private.is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;

  if p_user_id is null or not private.is_active_member_profile(p_user_id) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  if p_amount is null or p_amount = 0 or abs(p_amount) > 1000000 then
    raise exception 'Invalid amount' using errcode = '22023';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'Note too long' using errcode = '22023';
  end if;

  perform private.record_point(
    p_user_id,
    p_amount,
    'admin_adjustment',
    null,
    v_note,
    (select auth.uid())
  );

  return jsonb_build_object('ok', true, 'amount', p_amount, 'user_id', p_user_id);
end;
$$;

revoke all on function public.adjust_member_birre(uuid, integer, text) from public;
grant execute on function public.adjust_member_birre(uuid, integer, text) to authenticated;
