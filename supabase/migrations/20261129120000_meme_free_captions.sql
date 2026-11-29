-- Make it Meme: captions can be positioned and styled freely. Every caption is
-- stored as validated JSON and re-rendered on the server; the JPEG is never
-- trusted from the client. Old submissions keep their top/bottom slots.

alter table public.daily_memes
  add column captions jsonb;

alter table public.daily_memes
  add constraint daily_memes_captions_shape check (
    captions is null or jsonb_typeof(captions) = 'array'
  );

-- Backfill history with the old fixed top/bottom captions and default style.
update public.daily_memes meme
set captions = (
  select coalesce(jsonb_agg(legacy.caption order by legacy.position), '[]'::jsonb)
  from (
    select
      1 as position,
      jsonb_build_object(
        'text', btrim(meme.top_text), 'x', 50, 'y', 10, 'scale', 1,
        'rotation', 0, 'align', 'center', 'uppercase', true,
        'color', 'white', 'outlineColor', 'ink', 'outlineWidth', 0.17,
        'background', false, 'letterSpacing', 0, 'lineHeight', 1.05
      ) as caption
    where nullif(btrim(coalesce(meme.top_text, '')), '') is not null
    union all
    select
      2,
      jsonb_build_object(
        'text', btrim(meme.bottom_text), 'x', 50, 'y', 90, 'scale', 1,
        'rotation', 0, 'align', 'center', 'uppercase', true,
        'color', 'white', 'outlineColor', 'ink', 'outlineWidth', 0.17,
        'background', false, 'letterSpacing', 0, 'lineHeight', 1.05
      )
    where nullif(btrim(coalesce(meme.bottom_text, '')), '') is not null
  ) legacy
)
where nullif(btrim(coalesce(meme.top_text, '')), '') is not null
   or nullif(btrim(coalesce(meme.bottom_text, '')), '') is not null;

-- ---------------------------------------------------------------------------
-- Trusted validation: clamp every numeric field and accept only palette names.
-- ---------------------------------------------------------------------------

create or replace function private.meme_number(
  value jsonb, fallback numeric, lower_bound numeric, upper_bound numeric
)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(value) = 'number'
      then greatest(lower_bound, least(upper_bound, (value #>> '{}')::numeric))
    else fallback
  end;
$$;

-- Replace the old signature: keeping both overloads makes four-argument calls
-- ambiguous. The new function has defaults, so old callers still work.
drop function if exists public.submit_daily_meme(uuid, text, text, text);

create or replace function public.submit_daily_meme(
  p_activity_id uuid,
  p_object_path text,
  p_top_text text default null,
  p_bottom_text text default null,
  p_captions jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_captions jsonb := '[]'::jsonb;
  v_caption jsonb;
  v_text text;
  v_position bigint;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select activity.* into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null or v_activity.kind <> 'meme' then
    raise exception 'Meme activity not found' using errcode = '22023';
  end if;
  if v_activity.status <> 'open' or now() < v_activity.opens_at or now() >= v_activity.closes_at then
    raise exception 'The activity is closed' using errcode = '55000';
  end if;

  if p_object_path is null
     or p_object_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid meme image' using errcode = '22023';
  end if;

  if p_captions is not null then
    if jsonb_typeof(p_captions) <> 'array'
       or jsonb_array_length(p_captions) < 1
       or jsonb_array_length(p_captions) > 3 then
      raise exception 'Between 1 and 3 captions are required' using errcode = '22023';
    end if;

    for v_caption in select value from jsonb_array_elements(p_captions) loop
      v_text := nullif(btrim(coalesce(v_caption->>'text', '')), '');
      if v_text is null or char_length(v_text) > 60 then
        raise exception 'Invalid caption text' using errcode = '22023';
      end if;

      v_captions := v_captions || jsonb_build_object(
        'text', v_text,
        'x', private.meme_number(v_caption->'x', 50, 0, 100),
        'y', private.meme_number(v_caption->'y', 50, 0, 100),
        'scale', private.meme_number(v_caption->'scale', 1, 0.6, 1.6),
        'rotation', private.meme_number(v_caption->'rotation', 0, -180, 180),
        'align', case when coalesce(v_caption->>'align', '') in ('left', 'center', 'right')
          then v_caption->>'align' else 'center' end,
        'uppercase', case when jsonb_typeof(v_caption->'uppercase') = 'boolean'
          then (v_caption->>'uppercase')::boolean else true end,
        'color', case when coalesce(v_caption->>'color', '') in ('white', 'ink', 'cream', 'gold', 'coral', 'green')
          then v_caption->>'color' else 'white' end,
        'outlineColor', case when coalesce(v_caption->>'outlineColor', '') in ('white', 'ink', 'cream', 'gold', 'coral', 'green')
          then v_caption->>'outlineColor' else 'ink' end,
        'outlineWidth', private.meme_number(v_caption->'outlineWidth', 0.17, 0, 0.25),
        'background', case when jsonb_typeof(v_caption->'background') = 'boolean'
          then (v_caption->>'background')::boolean else false end,
        'letterSpacing', private.meme_number(v_caption->'letterSpacing', 0, -0.05, 0.2),
        'lineHeight', private.meme_number(v_caption->'lineHeight', 1.05, 0.9, 1.6)
      );
    end loop;
  else
    -- Legacy callers (QA bots) still submit the old top/bottom slots.
    for v_text, v_position in
      select btrim(entry.value), entry.position
      from unnest(array[coalesce(p_top_text, ''), coalesce(p_bottom_text, '')])
        with ordinality as entry(value, position)
      where nullif(btrim(entry.value), '') is not null
    loop
      if char_length(v_text) > 60 then
        raise exception 'Captions must be at most 60 characters' using errcode = '22023';
      end if;

      v_captions := v_captions || jsonb_build_object(
        'text', v_text,
        'x', 50,
        'y', case when v_position = 1 then 10 else 90 end,
        'scale', 1,
        'rotation', 0,
        'align', 'center',
        'uppercase', true,
        'color', 'white',
        'outlineColor', 'ink',
        'outlineWidth', 0.17,
        'background', false,
        'letterSpacing', 0,
        'lineHeight', 1.05
      );
    end loop;
  end if;

  if jsonb_array_length(v_captions) = 0 then
    raise exception 'At least one caption is required' using errcode = '22023';
  end if;

  insert into public.daily_memes (activity_id, user_id, object_path, top_text, bottom_text, captions)
  values (
    p_activity_id,
    v_user,
    p_object_path,
    case when p_captions is null then nullif(btrim(coalesce(p_top_text, '')), '') end,
    case when p_captions is null then nullif(btrim(coalesce(p_bottom_text, '')), '') end,
    v_captions
  )
  on conflict (activity_id, user_id) do update
  set object_path = excluded.object_path,
      top_text = excluded.top_text,
      bottom_text = excluded.bottom_text,
      captions = excluded.captions,
      updated_at = now();
end;
$$;

revoke all on function public.submit_daily_meme(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_daily_meme(uuid, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Read model: include the captions so old memes stay reproducible.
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
