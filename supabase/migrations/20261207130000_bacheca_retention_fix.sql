-- Correction to 20261207120000: the board-image guard in
-- mark_daily_photos_deleted() must not compare activity.photo_path with the pool
-- entry path. The activity path is cleared earlier in the same function, so the
-- comparison stopped expired images from withdrawing their pool entry. Board
-- images are still protected by the object-path check alone.

create or replace function public.mark_daily_photos_deleted(p_paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_paths is null or coalesce(array_length(p_paths, 1), 0) = 0 then
    return;
  end if;

  update public.daily_activities activity
  set photo_path = null
  where activity.photo_path = any(p_paths)
    and activity.kind = 'photo'
    and activity.status = 'closed'
    and activity.closed_at + interval '30 days' <= now()
    and not exists (
      select 1 from public.memory_board_photos board
      where board.object_path = activity.photo_path
    );

  update public.daily_pool_entries entry
  set photo_path = null, status = 'withdrawn'
  where entry.photo_path = any(p_paths)
    and entry.kind = 'photo'
    and not exists (
      select 1 from public.memory_board_photos board
      where board.object_path = entry.photo_path
    )
    and exists (
      select 1
      from public.daily_activities activity
      where activity.pool_entry_id = entry.id
        and activity.status = 'closed'
        and activity.closed_at + interval '30 days' <= now()
    );
end;
$$;

revoke all on function public.mark_daily_photos_deleted(text[]) from public;
grant execute on function public.mark_daily_photos_deleted(text[]) to authenticated;
