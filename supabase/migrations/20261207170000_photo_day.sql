-- Optional exact day for group photos. The daily guessing game still uses only
-- month/year; the day is private metadata until the activity closes, then it
-- travels to the Bacheca where it becomes a precise date and sort key.
-- Existing rows keep a NULL day: we never invent a date we do not know.

alter table public.daily_pool_entries add column answer_day smallint;
alter table public.daily_activities add column answer_day smallint;

alter table public.daily_pool_entries drop constraint daily_pool_entries_photo;
alter table public.daily_pool_entries add constraint daily_pool_entries_photo check (
  case
    when kind = 'photo' then
      answer_month is not null and answer_month between 1 and 12
      and answer_year is not null and answer_year between 1900 and 2100
      and (
        answer_day is null
        or (answer_day between 1 and 31 and make_date(answer_year, answer_month, answer_day) is not null)
      )
      and (
        photo_path is null
        or photo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
      )
      and (status <> 'active' or photo_path is not null)
    else photo_path is null and answer_month is null and answer_year is null and answer_day is null
  end
);

alter table public.daily_activities drop constraint daily_activities_photo;
alter table public.daily_activities add constraint daily_activities_photo check (
  case
    when kind = 'photo' then
      answer_month is not null and answer_month between 1 and 12
      and answer_year is not null and answer_year between 1900 and 2100
      and (
        answer_day is null
        or (answer_day between 1 and 31 and make_date(answer_year, answer_month, answer_day) is not null)
      )
      and (
        photo_path is null
        or photo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
      )
      and (status <> 'open' or photo_path is not null)
    else photo_path is null and answer_month is null and answer_year is null and answer_day is null
  end
);

alter table public.memory_board_photos add column taken_date date;
alter table public.memory_board_photos add constraint memory_board_photos_taken_date check (
  taken_date is null
  or (
    extract(year from taken_date)::int = taken_year
    and extract(month from taken_date)::int = taken_month
  )
);

-- ---------------------------------------------------------------------------
-- Photo prompt submission. The old three-argument signature stays as a thin
-- wrapper for callers that do not know a day.
-- ---------------------------------------------------------------------------

create or replace function public.submit_photo(
  p_path text,
  p_month integer,
  p_year integer,
  p_day integer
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
    'photo', v_user, 'Quando è stata scattata questa foto?',
    v_path, p_month, p_year, p_day
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.submit_photo(text, integer, integer, integer) from public;
grant execute on function public.submit_photo(text, integer, integer, integer) to authenticated;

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
  select public.submit_photo(p_path, p_month, p_year, null);
$$;

revoke all on function public.submit_photo(text, integer, integer) from public;
grant execute on function public.submit_photo(text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Manual Bacheca uploads, with the same optional day.
-- ---------------------------------------------------------------------------

create or replace function public.add_memory_board_photo(
  p_object_path text,
  p_caption text,
  p_taken_month integer,
  p_taken_year integer,
  p_taken_day integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caption text := btrim(coalesce(p_caption, ''));
  v_taken_date date := null;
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

  if p_taken_day is not null then
    if p_taken_day < 1 or p_taken_day > 31 then
      raise exception 'Invalid photo day' using errcode = '22023';
    end if;
    begin
      v_taken_date := make_date(p_taken_year, p_taken_month, p_taken_day);
    exception when others then
      raise exception 'Invalid photo day' using errcode = '22023';
    end;
  end if;

  insert into public.memory_board_photos (
    object_path, source, uploader_id, caption, taken_month, taken_year, taken_date
  )
  values (
    p_object_path, 'upload', auth.uid(), v_caption, p_taken_month, p_taken_year, v_taken_date
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.add_memory_board_photo(text, text, integer, integer, integer) from public;
grant execute on function public.add_memory_board_photo(text, text, integer, integer, integer) to authenticated;

create or replace function public.add_memory_board_photo(
  p_object_path text,
  p_caption text,
  p_taken_month integer,
  p_taken_year integer
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.add_memory_board_photo(p_object_path, p_caption, p_taken_month, p_taken_year, null);
$$;

revoke all on function public.add_memory_board_photo(text, text, integer, integer) from public;
grant execute on function public.add_memory_board_photo(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Carry the day into the daily activity and keep it hidden until close.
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
    activity_date, kind, pool_entry_id, title, options,
    photo_path, answer_month, answer_year, answer_day,
    challenge_form, challenge_evidence, challenge_objective,
    challenge_unit, challenge_target, challenge_reward,
    opens_at, closes_at, eligible_member_count
  )
  values (
    v_date, v_entry.kind, v_entry.id, v_entry.title, v_entry.options,
    v_entry.photo_path, v_entry.answer_month, v_entry.answer_year, v_entry.answer_day,
    v_entry.challenge_form, v_entry.challenge_evidence, v_entry.challenge_objective,
    v_entry.challenge_unit, v_entry.challenge_target, v_entry.challenge_reward,
    private.zurich_day_start(v_date), private.zurich_day_start(v_date + 1), v_eligible
  )
  returning id into v_activity_id;

  return v_activity_id;
end;
$$;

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
  v_participation public.daily_participations;
  v_winner integer;
  v_template_path text;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if p_date is null then
    perform public.ensure_daily_activity();
  end if;

  select activity.* into v_activity
  from public.daily_activities activity
  where activity.activity_date = v_date;

  if v_activity.id is null then
    return null;
  end if;

  select participation.* into v_participation
  from public.daily_participations participation
  where participation.activity_id = v_activity.id
    and participation.user_id = v_viewer;

  if v_activity.kind = 'meme' then
    select entry.meme_path into v_template_path
    from public.daily_pool_entries entry
    where entry.id = v_activity.pool_entry_id;
  end if;

  if v_activity.status = 'closed' and v_activity.kind = 'poll' then
    select case when count(*) = 1 then min(ranked.option_index) end into v_winner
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
      select count(*) from public.daily_participations participation
      where participation.activity_id = v_activity.id
    ),
    'myOption', v_participation.option_index,
    'myPoints', coalesce((
      select sum(transaction.amount) from public.point_transactions transaction
      where transaction.user_id = v_viewer and transaction.source_id = v_activity.id
    ), 0),
    'winner', v_winner,
    'options', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'index', opt.position - 1,
          'label', opt.label,
          'votes', coalesce(counted.votes, 0)
        ) order by opt.position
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
    'myGuessMonth', v_participation.guess_month,
    'myGuessYear', v_participation.guess_year,
    'answerMonth', case when v_activity.status = 'closed'
      then v_activity.answer_month end,
    'answerYear', case when v_activity.status = 'closed'
      then v_activity.answer_year end,
    'answerDay', case when v_activity.status = 'closed'
      then v_activity.answer_day end,
    'correctCount', case when v_activity.status = 'closed' then (
      select count(*) from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.guess_month = v_activity.answer_month
        and participation.guess_year = v_activity.answer_year
    ) end,
    'challenge', case when v_activity.kind = 'custom' then jsonb_build_object(
      'form', v_activity.challenge_form,
      'evidence', v_activity.challenge_evidence,
      'objective', v_activity.challenge_objective,
      'unit', v_activity.challenge_unit,
      'target', v_activity.challenge_target,
      'reward', v_activity.challenge_reward
    ) end,
    'mySubmission', case when v_participation.review_status is not null
      then jsonb_build_object(
        'value', v_participation.submitted_value,
        'note', v_participation.submission_note,
        'proofPath', v_participation.proof_path,
        'status', v_participation.review_status,
        'reviewNote', v_participation.review_note
      ) end,
    'completedCount', case when v_activity.kind = 'custom' then (
      select count(*) from public.daily_participations participation
      where participation.activity_id = v_activity.id
        and participation.review_status = 'approved'
    ) end,
    'memeTemplatePath', v_template_path,
    'memes', case when v_activity.kind = 'meme' then coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', meme.id,
          'path', meme.object_path,
          'topText', meme.top_text,
          'bottomText', meme.bottom_text,
          'captions', meme.captions,
          'votes', (select count(*) from public.daily_meme_votes vote where vote.meme_id = meme.id),
          'authorName', case when v_activity.status = 'closed'
            then profile.display_name end
        ) order by meme.created_at
      )
      from public.daily_memes meme
      left join public.profiles profile on profile.id = meme.user_id
      where meme.activity_id = v_activity.id
    ), '[]'::jsonb) end,
    'myMemeId', (
      select meme.id from public.daily_memes meme
      where meme.activity_id = v_activity.id and meme.user_id = v_viewer
    ),
    'myMemeVoteId', (
      select vote.meme_id from public.daily_meme_votes vote
      where vote.activity_id = v_activity.id and vote.voter_id = v_viewer
    ),
    'memeTotalVotes', case when v_activity.kind = 'meme' then (
      select count(*) from public.daily_meme_votes vote
      where vote.activity_id = v_activity.id
    ) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Carry the day into the board, preserving the dedupe guard.
-- ---------------------------------------------------------------------------

create or replace function private.memory_board_from_daily_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uploader uuid;
  v_taken_date date := null;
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

  if new.answer_day is not null then
    begin
      v_taken_date := make_date(new.answer_year, new.answer_month, new.answer_day);
    exception when others then
      v_taken_date := null;
    end;
  end if;

  insert into public.memory_board_photos (
    object_path, source, source_activity_id, uploader_id,
    caption, taken_month, taken_year, taken_date, created_at
  )
  values (
    new.photo_path, 'daily_photo', new.id, v_uploader,
    new.title, new.answer_month, new.answer_year, v_taken_date, coalesce(new.closed_at, now())
  )
  on conflict (source_activity_id) do nothing;

  return null;
end;
$$;

revoke all on function private.memory_board_from_daily_photo() from public, anon, authenticated;
