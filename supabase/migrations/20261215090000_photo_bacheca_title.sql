-- Birre Calde — optional title for Foto del giorno proposals
--
-- A photo prompt's title is copied into daily_activities at draw time and is
-- used as the Bacheca caption when the activity closes. Until now every photo
-- used the generic question, so all board photos shared one caption. Members
-- can now supply their own title; a blank title keeps the existing default.
--
-- No schema or data change: the existing daily_pool_entries.title is reused.
-- The four-argument submit_photo is replaced by a five-argument version with
-- an optional title, and the three-argument wrapper stays for old callers.

drop function public.submit_photo(text, integer, integer, integer);

create or replace function public.submit_photo(
  p_path text,
  p_month integer,
  p_year integer,
  p_day integer,
  p_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_path text := btrim(coalesce(p_path, ''));
  v_entry_id uuid;
  v_title text := 'Quando è stata scattata questa foto?';
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if v_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid photo path' using errcode = '22023';
  end if;

  if p_month is null or p_month < 1 or p_month > 12 then
    raise exception 'Invalid photo month' using errcode = '22023';
  end if;

  if p_year is null or p_year < 1900 or p_year > 2100 then
    raise exception 'Invalid photo year' using errcode = '22023';
  end if;

  if p_day is not null then
    if p_day < 1 or p_day > 31 then
      raise exception 'Invalid photo day' using errcode = '22023';
    end if;
    begin
      perform make_date(p_year, p_month, p_day);
    exception when others then
      raise exception 'Invalid photo day' using errcode = '22023';
    end;
  end if;

  if p_title is not null then
    v_title := btrim(p_title);
    if v_title = '' then
      v_title := 'Quando è stata scattata questa foto?';
    elsif char_length(v_title) < 5 or char_length(v_title) > 140 then
      raise exception 'Invalid photo title' using errcode = '22023';
    end if;
  end if;

  if not exists (
    select 1 from storage.objects
    where bucket_id = 'daily-photos' and name = v_path
  ) then
    raise exception 'Photo not found' using errcode = '22023';
  end if;

  insert into public.daily_pool_entries (
    kind, created_by, title, photo_path, answer_month, answer_year, answer_day
  )
  values (
    'photo', v_user, v_title, v_path, p_month, p_year, p_day
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_photo(text, integer, integer, integer, text) from public;
grant execute on function public.submit_photo(text, integer, integer, integer, text) to authenticated;

create or replace function public.submit_photo(
  p_path text,
  p_month integer,
  p_year integer
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.submit_photo(p_path, p_month, p_year, null, null);
$$;

revoke all on function public.submit_photo(text, integer, integer) from public;
grant execute on function public.submit_photo(text, integer, integer) to authenticated;
