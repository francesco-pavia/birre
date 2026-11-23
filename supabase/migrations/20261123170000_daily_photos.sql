-- Birre Calde — daily photo activity (Foto del giorno)
--
-- A member uploads a group photo and records the hidden month/year. When the
-- photo is drawn, every member gets one immutable month/year guess; a correct
-- guess earns 50 Birre when the activity closes. The image lives in a private
-- bucket, is served through short-lived signed URLs, and is deleted 30 days
-- after close while the result and the hidden answer stay in history.
--
-- Security model:
--   * The bucket has no client policies. Only the server, using the secret key,
--     uploads, signs, and deletes; clients never receive a public object URL.
--   * The hidden month/year is returned by get_daily_activity only once closed.
--   * Guesses and awards go through SECURITY DEFINER functions, and the ledger
--     key makes the close award idempotent.

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('daily-photos', 'daily-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.daily_pool_entries
  add column photo_path text,
  add column answer_month smallint,
  add column answer_year smallint;

alter table public.daily_pool_entries
  add constraint daily_pool_entries_photo check (
    case
      when kind = 'photo' then
        answer_month is not null and answer_month between 1 and 12
        and answer_year is not null and answer_year between 1900 and 2100
        and (
          photo_path is null
          or photo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
        )
        and (status <> 'active' or photo_path is not null)
      else photo_path is null and answer_month is null and answer_year is null
    end
  );

alter table public.daily_activities
  add column photo_path text,
  add column answer_month smallint,
  add column answer_year smallint;

alter table public.daily_activities
  add constraint daily_activities_photo check (
    case
      when kind = 'photo' then
        answer_month is not null and answer_month between 1 and 12
        and answer_year is not null and answer_year between 1900 and 2100
        and (
          photo_path is null
          or photo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
        )
        and (status <> 'open' or photo_path is not null)
      else photo_path is null and answer_month is null and answer_year is null
    end
  );

alter table public.daily_participations
  add column guess_month smallint,
  add column guess_year smallint;

-- A participation holds either a poll option or a photo guess, never both.
alter table public.daily_participations
  add constraint daily_participations_answer check (
    (option_index is not null and guess_month is null and guess_year is null)
    or (
      option_index is null
      and guess_month is not null and guess_month between 1 and 12
      and guess_year is not null and guess_year between 1900 and 2100
    )
  );

-- ---------------------------------------------------------------------------
-- Draw and close
-- ---------------------------------------------------------------------------

create or replace function public.ensure_daily_activity()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date := private.current_zurich_date();
  v_activity_id uuid;
  v_kinds public.daily_activity_kind[];
  v_kind public.daily_activity_kind;
  v_entry public.daily_pool_entries;
  v_eligible integer;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  perform private.close_due_daily_activities();

  select activity.id
  into v_activity_id
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity_id is not null then
    return v_activity_id;
  end if;

  -- Serialize the draw for this day so two requests cannot create two
  -- activities or spend two pool entries.
  perform pg_advisory_xact_lock(hashtext('birre:daily_activity'));

  select activity.id
  into v_activity_id
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity_id is not null then
    return v_activity_id;
  end if;

  select array_agg(distinct entry.kind)
  into v_kinds
  from public.daily_pool_entries entry
  where entry.status = 'active';

  if coalesce(array_length(v_kinds, 1), 0) = 0 then
    return null;
  end if;

  v_kind := v_kinds[1 + floor(random() * array_length(v_kinds, 1))::integer];
  v_entry := private.draw_pool_entry(v_kind);

  if v_entry.id is null then
    return null;
  end if;

  select count(*)::integer
  into v_eligible
  from public.memberships membership
  where membership.status = 'active';

  insert into public.daily_activities (
    activity_date,
    kind,
    pool_entry_id,
    title,
    options,
    photo_path,
    answer_month,
    answer_year,
    opens_at,
    closes_at,
    eligible_member_count
  )
  values (
    v_date,
    v_entry.kind,
    v_entry.id,
    v_entry.title,
    v_entry.options,
    v_entry.photo_path,
    v_entry.answer_month,
    v_entry.answer_year,
    private.zurich_day_start(v_date),
    private.zurich_day_start(v_date + 1),
    v_eligible
  )
  returning id into v_activity_id;

  return v_activity_id;
end;
$$;

create or replace function private.close_daily_activity(
  p_activity_id uuid,
  p_closed_at timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity public.daily_activities;
  v_max integer;
  v_leaders integer;
  v_winner integer;
  v_user uuid;
  v_closed_at timestamptz := coalesce(p_closed_at, now());
begin
  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null or v_activity.status = 'closed' then
    return;
  end if;

  if v_activity.kind = 'poll' then
    select max(counted.votes)
    into v_max
    from (
      select participation.option_index, count(*)::integer as votes
      from public.daily_participations participation
      where participation.activity_id = p_activity_id
        and participation.option_index is not null
      group by participation.option_index
    ) counted;

    if coalesce(v_max, 0) > 0 then
      select count(*)
      into v_leaders
      from (
        select participation.option_index, count(*)::integer as votes
        from public.daily_participations participation
        where participation.activity_id = p_activity_id
          and participation.option_index is not null
        group by participation.option_index
      ) counted
      where counted.votes = v_max;

      if v_leaders = 1 then
        select counted.option_index
        into v_winner
        from (
          select participation.option_index, count(*)::integer as votes
          from public.daily_participations participation
          where participation.activity_id = p_activity_id
            and participation.option_index is not null
          group by participation.option_index
        ) counted
        where counted.votes = v_max;

        for v_user in
          select participation.user_id
          from public.daily_participations participation
          where participation.activity_id = p_activity_id
            and participation.option_index = v_winner
        loop
          perform private.record_point(
            v_user,
            25,
            'daily_poll_bonus',
            p_activity_id,
            'Bonus sondaggio',
            null,
            private.zurich_month_start(v_activity.opens_at)
          );
        end loop;
      end if;
    end if;
  end if;

  -- A photo guess is scored only at close, because the answer stays hidden
  -- until then. The ledger key pays each correct member once.
  if v_activity.kind = 'photo' then
    for v_user in
      select participation.user_id
      from public.daily_participations participation
      where participation.activity_id = p_activity_id
        and participation.guess_month = v_activity.answer_month
        and participation.guess_year = v_activity.answer_year
    loop
      perform private.record_point(
        v_user,
        50,
        'daily_photo_correct',
        p_activity_id,
        'Foto del giorno',
        null,
        private.zurich_month_start(v_activity.opens_at)
      );
    end loop;
  end if;

  update public.daily_activities
  set status = 'closed', closed_at = v_closed_at
  where id = p_activity_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read payload
-- ---------------------------------------------------------------------------

create or replace function public.get_daily_activity(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_date date := coalesce(p_date, private.current_zurich_date());
  v_activity public.daily_activities;
  v_winner integer;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_date is null then
    perform public.ensure_daily_activity();
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity.id is null then
    return null;
  end if;

  if v_activity.status = 'closed' and v_activity.kind = 'poll' then
    select case when count(*) = 1 then min(ranked.option_index) end
    into v_winner
    from (
      select
        participation.option_index,
        dense_rank() over (order by count(*) desc) as position
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.option_index is not null
      group by participation.option_index
    ) ranked
    where ranked.position = 1;
  end if;

  return jsonb_build_object(
    'id', v_activity.id,
    'date', v_activity.activity_date,
    'kind', v_activity.kind,
    'title', v_activity.title,
    'status', v_activity.status,
    'opensAt', v_activity.opens_at,
    'closesAt', v_activity.closes_at,
    'eligible', v_activity.eligible_member_count,
    'totalVotes', (
      select count(*)
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
    ),
    'myOption', (
      select participation.option_index
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.user_id = v_viewer
    ),
    'myPoints', coalesce((
      select sum(transaction.amount)
      from public.point_transactions transaction
      where transaction.user_id = v_viewer
        and transaction.source_id = v_activity.id
    ), 0),
    'winner', v_winner,
    'options', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'index', opt.position - 1,
          'label', opt.label,
          'votes', coalesce(counted.votes, 0)
        )
        order by opt.position
      )
      from unnest(v_activity.options) with ordinality as opt(label, position)
      left join (
        select participation.option_index, count(*)::integer as votes
        from public.daily_participations participation
        where participation.activity_id = v_activity.id
          and participation.option_index is not null
        group by participation.option_index
      ) counted on counted.option_index = opt.position - 1
    ), '[]'::jsonb),
    'photoPath', v_activity.photo_path,
    'myGuessMonth', (
      select participation.guess_month
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.user_id = v_viewer
    ),
    'myGuessYear', (
      select participation.guess_year
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.user_id = v_viewer
    ),
    'answerMonth', case when v_activity.status = 'closed'
      then v_activity.answer_month end,
    'answerYear', case when v_activity.status = 'closed'
      then v_activity.answer_year end,
    'correctCount', case when v_activity.status = 'closed' then (
      select count(*)
      from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.guess_month = v_activity.answer_month
        and participation.guess_year = v_activity.answer_year
    ) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Submission and guessing
-- ---------------------------------------------------------------------------

-- Registers an already-uploaded, metadata-stripped image as a photo prompt.
-- The path must be an unguessable object name that really exists in the bucket.
create or replace function public.submit_photo(
  p_path text,
  p_month integer,
  p_year integer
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

  if not exists (
    select 1
    from storage.objects object
    where object.bucket_id = 'daily-photos'
      and object.name = v_path
  ) then
    raise exception 'Photo not found' using errcode = '22023';
  end if;

  insert into public.daily_pool_entries (
    kind,
    created_by,
    title,
    photo_path,
    answer_month,
    answer_year
  )
  values (
    'photo',
    v_user,
    'Quando è stata scattata questa foto?',
    v_path,
    p_month,
    p_year
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_photo(text, integer, integer) from public;
grant execute on function public.submit_photo(text, integer, integer) to authenticated;

-- One immutable guess per member. Nothing is awarded here: correctness is only
-- known at close, so the 50 Birre are paid by private.close_daily_activity.
create or replace function public.guess_daily_photo(
  p_activity_id uuid,
  p_month integer,
  p_year integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_activity public.daily_activities;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null then
    raise exception 'Activity not found' using errcode = '22023';
  end if;

  if v_activity.kind <> 'photo' then
    raise exception 'Activity is not a photo' using errcode = '22023';
  end if;

  if v_activity.status <> 'open'
    or now() < v_activity.opens_at
    or now() >= v_activity.closes_at
  then
    raise exception 'Photo activity is closed' using errcode = '55000';
  end if;

  if p_month is null or p_month < 1 or p_month > 12 then
    raise exception 'Invalid guess month' using errcode = '22023';
  end if;

  if p_year is null or p_year < 1900 or p_year > 2100 then
    raise exception 'Invalid guess year' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.daily_participations participation
    where participation.activity_id = p_activity_id
      and participation.user_id = v_user
  ) then
    raise exception 'Guess already recorded' using errcode = '22023';
  end if;

  insert into public.daily_participations (
    activity_id,
    user_id,
    guess_month,
    guess_year
  )
  values (p_activity_id, v_user, p_month, p_year);

  return public.get_daily_activity(v_activity.activity_date);
end;
$$;

revoke all on function public.guess_daily_photo(uuid, integer, integer) from public;
grant execute on function public.guess_daily_photo(uuid, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Image retention
-- ---------------------------------------------------------------------------

-- Images are removed 30 days after the activity closes. The server deletes the
-- objects, then marks them gone; the result and hidden answer stay in history.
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
    and activity.closed_at + interval '30 days' <= now();
end;
$$;

revoke all on function public.list_expired_daily_photos() from public;
grant execute on function public.list_expired_daily_photos() to authenticated;

-- Only rows whose retention window has really expired can be cleared, so a
-- member cannot hide a live photo by calling this directly. A pool entry whose
-- image is gone is withdrawn, because it can no longer be drawn.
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
    and activity.closed_at + interval '30 days' <= now();

  update public.daily_pool_entries entry
  set photo_path = null, status = 'withdrawn'
  where entry.photo_path = any(p_paths)
    and entry.kind = 'photo'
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
