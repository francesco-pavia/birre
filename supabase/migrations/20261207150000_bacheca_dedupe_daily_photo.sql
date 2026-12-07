-- A Foto del giorno pool entry can be drawn again after its shuffle cycle is
-- exhausted. The same stored image was therefore creating one board row per
-- draw. Keep one board entry per object path: a repeated draw is still a valid
-- game day, but it is not a new memory. Existing rows are left untouched; the
-- read model already hides duplicate paths.

create or replace function private.memory_board_from_daily_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uploader uuid;
begin
  if tg_op <> 'UPDATE' or new.status <> 'closed' or old.status = 'closed' then
    return null;
  end if;
  if new.kind <> 'photo' or new.photo_path is null then
    return null;
  end if;

  if exists (
    select 1 from public.memory_board_photos
    where object_path = new.photo_path
  ) then
    return null;
  end if;

  select created_by into v_uploader
  from public.daily_pool_entries
  where id = new.pool_entry_id;

  insert into public.memory_board_photos (
    object_path, source, source_activity_id, uploader_id,
    caption, taken_month, taken_year, created_at
  )
  values (
    new.photo_path, 'daily_photo', new.id, v_uploader,
    new.title, new.answer_month, new.answer_year, coalesce(new.closed_at, now())
  )
  on conflict (source_activity_id) do nothing;

  return null;
end;
$$;

revoke all on function private.memory_board_from_daily_photo() from public, anon, authenticated;
