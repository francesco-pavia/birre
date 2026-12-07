-- Bacheca delle Memorie: a permanent, group-visible board of group photos.
-- Photos come from dedicated uploads and from Foto del giorno activities once
-- they close. The image stays in the private `daily-photos` bucket and is only
-- ever served through a short-lived, server-signed URL. Timeline images are
-- deliberately exempt from the 30-day game-photo retention sweep.

create type public.memory_board_photo_source as enum ('upload', 'daily_photo');

create table public.memory_board_photos (
  id uuid primary key default gen_random_uuid(),
  object_path text not null
    constraint memory_board_photos_path check (
      object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    ),
  source public.memory_board_photo_source not null,
  source_activity_id uuid unique
    references public.daily_activities (id) on delete restrict,
  -- The uploader may disappear from auth; the photo stays in group history.
  uploader_id uuid references auth.users (id) on delete set null,
  caption text not null default ''
    constraint memory_board_photos_caption check (char_length(btrim(caption)) <= 140),
  taken_month smallint not null
    constraint memory_board_photos_month check (taken_month between 1 and 12),
  taken_year smallint not null
    constraint memory_board_photos_year check (taken_year between 1900 and 2100),
  created_at timestamptz not null default now()
);

create index memory_board_photos_order_idx
  on public.memory_board_photos (taken_year desc, taken_month desc, created_at desc);

alter table public.memory_board_photos enable row level security;

-- Active members see the whole board. There is no per-photo visibility setting.
create policy memory_board_photos_select on public.memory_board_photos
  for select to authenticated
  using ((select private.is_active_member()));

-- The uploader or an Administrator may remove a photo; ordinary members cannot.
create policy memory_board_photos_delete on public.memory_board_photos
  for delete to authenticated
  using (
    (select private.is_active_member())
    and (uploader_id = auth.uid() or (select private.is_admin()))
  );

revoke all on table public.memory_board_photos from public, anon, authenticated;
grant select, delete on public.memory_board_photos to authenticated;
grant all on public.memory_board_photos to service_role;

-- Group-visible and RLS-filtered, so it follows the same live-refresh path as
-- the other shared tables instead of the content-free activity tick.
alter publication supabase_realtime add table public.memory_board_photos;

-- Backfill closed photo activities whose image is still stored. Activities
-- whose image was already deleted before this migration cannot be recovered.
insert into public.memory_board_photos (
  object_path, source, source_activity_id, uploader_id,
  caption, taken_month, taken_year, created_at
)
select
  activity.photo_path,
  'daily_photo',
  activity.id,
  entry.created_by,
  activity.title,
  activity.answer_month,
  activity.answer_year,
  coalesce(activity.closed_at, now())
from public.daily_activities activity
join public.daily_pool_entries entry on entry.id = activity.pool_entry_id
where activity.kind = 'photo'
  and activity.status = 'closed'
  and activity.photo_path is not null
on conflict (source_activity_id) do nothing;

-- ---------------------------------------------------------------------------
-- Server-owned registration of a dedicated upload. The browser resize and the
-- Storage upload happen in the server action; the database only registers an
-- object that already exists in the private bucket.
-- ---------------------------------------------------------------------------

create or replace function public.add_memory_board_photo(
  p_object_path text,
  p_caption text,
  p_taken_month integer,
  p_taken_year integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caption text := btrim(coalesce(p_caption, ''));
  v_id uuid;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_object_path is null
     or p_object_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid photo path' using errcode = '22023';
  end if;

  if not exists (
    select 1 from storage.objects
    where bucket_id = 'daily-photos' and name = p_object_path
  ) then
    raise exception 'Invalid photo path' using errcode = '22023';
  end if;

  if char_length(v_caption) > 140 then
    raise exception 'Caption too long' using errcode = '22023';
  end if;

  if p_taken_month is null or p_taken_month not between 1 and 12
     or p_taken_year is null or p_taken_year not between 1900 and 2100 then
    raise exception 'Invalid photo date' using errcode = '22023';
  end if;

  insert into public.memory_board_photos (
    object_path, source, uploader_id, caption, taken_month, taken_year
  )
  values (
    p_object_path, 'upload', auth.uid(), v_caption, p_taken_month, p_taken_year
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.add_memory_board_photo(text, text, integer, integer) from public, anon;
grant execute on function public.add_memory_board_photo(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Automatic carry-over: once a Foto del giorno activity closes, the answer is
-- public and its image becomes a permanent board entry. The trigger is
-- idempotent and runs with the rights of its owner.
-- ---------------------------------------------------------------------------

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

create trigger memory_board_daily_photo_close
  after update of status on public.daily_activities
  for each row execute function private.memory_board_from_daily_photo();

-- ---------------------------------------------------------------------------
-- A board image is never deleted by the 30-day game-image sweep. Check by
-- object path so a repeated pool entry cannot delete an image still on board.
-- ---------------------------------------------------------------------------

create or replace function public.list_expired_daily_photos()
returns table(photo_path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return query
  select activity.photo_path
  from public.daily_activities activity
  where activity.kind = 'photo'
    and activity.status = 'closed'
    and activity.photo_path is not null
    and activity.closed_at + interval '30 days' <= now()
    and not exists (
      select 1 from public.memory_board_photos board
      where board.object_path = activity.photo_path
    );
end;
$$;

revoke all on function public.list_expired_daily_photos() from public;
grant execute on function public.list_expired_daily_photos() to authenticated;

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
        and activity.photo_path = entry.photo_path
        and activity.status = 'closed'
        and activity.closed_at + interval '30 days' <= now()
    );
end;
$$;

revoke all on function public.mark_daily_photos_deleted(text[]) from public;
grant execute on function public.mark_daily_photos_deleted(text[]) to authenticated;
