-- Fourth daily format: Make it Meme.
-- A member-submitted template is drawn by the existing daily type draw. Members
-- captions it in the browser, memes stay anonymous while voting, and each
-- creator receives 10 Birre per vote when the activity closes.

alter type public.daily_activity_kind add value if not exists 'meme';
alter type public.point_reason add value if not exists 'daily_meme_vote';

insert into public.daily_pool_state (kind)
values ('meme')
on conflict (kind) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('meme-templates', 'meme-templates', false, 5242880, array['image/jpeg']),
  ('meme-submissions', 'meme-submissions', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.daily_pool_entries
  add column meme_path text;

alter table public.daily_pool_entries
  add constraint daily_pool_entries_meme check (
    case
      when kind = 'meme' then
        (meme_path is null
          or meme_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
        and (status <> 'active' or meme_path is not null)
      else meme_path is null
    end
  );

create table public.daily_memes (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.daily_activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  object_path text check (
    object_path is null
    or object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  ),
  top_text text,
  bottom_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_memes_text_length check (
    (top_text is null or char_length(top_text) <= 60)
    and (bottom_text is null or char_length(bottom_text) <= 60)
  ),
  constraint daily_memes_one_per_member unique (activity_id, user_id)
);

create table public.daily_meme_votes (
  activity_id uuid not null references public.daily_activities (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  meme_id uuid not null references public.daily_memes (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (activity_id, voter_id)
);

create index daily_meme_votes_meme_idx on public.daily_meme_votes (meme_id);

create trigger daily_memes_set_updated_at
  before update on public.daily_memes
  for each row execute function private.set_updated_at();

create trigger daily_meme_votes_set_updated_at
  before update on public.daily_meme_votes
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: only the owner can touch their own meme or vote. The read model for
-- voting and the final reveal goes through the security-definer RPC.
-- ---------------------------------------------------------------------------

alter table public.daily_memes enable row level security;
alter table public.daily_meme_votes enable row level security;

revoke all on table public.daily_memes from anon, authenticated;
grant select, insert, update, delete on table public.daily_memes to authenticated;
create policy daily_memes_owner on public.daily_memes
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_member()))
  with check (user_id = (select auth.uid()) and (select private.is_active_member()));

revoke all on table public.daily_meme_votes from anon, authenticated;
grant select, insert, update, delete on table public.daily_meme_votes to authenticated;
create policy daily_meme_votes_owner on public.daily_meme_votes
  for all to authenticated
  using (voter_id = (select auth.uid()) and (select private.is_active_member()))
  with check (voter_id = (select auth.uid()) and (select private.is_active_member()));

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------

create or replace function public.submit_meme_template(p_title text, p_object_path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 5 or char_length(v_title) > 140 then
    raise exception 'Title must be between 5 and 140 characters' using errcode = '22023';
  end if;

  if p_object_path is null
     or p_object_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    raise exception 'Invalid template image' using errcode = '22023';
  end if;

  insert into public.daily_pool_entries (kind, created_by, title, meme_path)
  values ('meme', v_user, v_title, p_object_path)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.get_meme_template_path(p_activity_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select entry.meme_path into v_path
  from public.daily_activities activity
  join public.daily_pool_entries entry on entry.id = activity.pool_entry_id
  where activity.id = p_activity_id and activity.kind = 'meme';

  return v_path;
end;
$$;

create or replace function public.submit_daily_meme(
  p_activity_id uuid,
  p_object_path text,
  p_top_text text default null,
  p_bottom_text text default null
)
returns void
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

  if char_length(coalesce(p_top_text, '')) > 60 or char_length(coalesce(p_bottom_text, '')) > 60 then
    raise exception 'Captions must be at most 60 characters' using errcode = '22023';
  end if;

  insert into public.daily_memes (activity_id, user_id, object_path, top_text, bottom_text)
  values (p_activity_id, v_user, p_object_path, nullif(btrim(coalesce(p_top_text, '')), ''),
          nullif(btrim(coalesce(p_bottom_text, '')), ''))
  on conflict (activity_id, user_id) do update
  set object_path = excluded.object_path,
      top_text = excluded.top_text,
      bottom_text = excluded.bottom_text,
      updated_at = now();
end;
$$;

create or replace function public.vote_daily_meme(p_activity_id uuid, p_meme_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_author uuid;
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

  select user_id into v_author
  from public.daily_memes
  where id = p_meme_id and activity_id = p_activity_id;

  if v_author is null then
    raise exception 'Meme not found in this activity' using errcode = '22023';
  end if;
  if v_author = v_user then
    raise exception 'You cannot vote your own meme' using errcode = '22023';
  end if;

  insert into public.daily_meme_votes (activity_id, voter_id, meme_id)
  values (p_activity_id, v_user, p_meme_id)
  on conflict (activity_id, voter_id) do update
  set meme_id = excluded.meme_id, updated_at = now();
end;
$$;

revoke all on function public.submit_meme_template(text, text) from public, anon, authenticated;
grant execute on function public.submit_meme_template(text, text) to authenticated;
revoke all on function public.get_meme_template_path(uuid) from public, anon, authenticated;
grant execute on function public.get_meme_template_path(uuid) to authenticated;
revoke all on function public.submit_daily_meme(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_daily_meme(uuid, text, text, text) to authenticated;
revoke all on function public.vote_daily_meme(uuid, uuid) from public, anon, authenticated;
grant execute on function public.vote_daily_meme(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Editing a template: like photo entries, replace it instead of editing it.
-- ---------------------------------------------------------------------------

create or replace function public.edit_daily_pool_entry(
  p_entry_id uuid,
  p_title text,
  p_options text[],
  p_objective text,
  p_unit text,
  p_target numeric,
  p_reward integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_entry public.daily_pool_entries%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_options text[];
  v_objective text := btrim(coalesce(p_objective, ''));
  v_unit text := nullif(btrim(coalesce(p_unit, '')), '');
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select entry.* into v_entry
  from public.daily_pool_entries entry
  where entry.id = p_entry_id
  for update;

  if v_entry.id is null or v_entry.created_by <> v_user then
    raise exception 'Only the creator can edit this entry' using errcode = '42501';
  end if;
  if v_entry.status <> 'active' then
    raise exception 'Entry is withdrawn' using errcode = '55000';
  end if;
  if v_entry.drawn_cycle is not null then
    raise exception 'Entry has already been drawn and is locked' using errcode = '55000';
  end if;
  if char_length(v_title) < 5 or char_length(v_title) > 140 then
    raise exception 'Title must be between 5 and 140 characters' using errcode = '22023';
  end if;

  if v_entry.kind = 'photo' or v_entry.kind = 'meme' then
    raise exception 'Image entries must be withdrawn and re-submitted' using errcode = '22023';
  elsif v_entry.kind = 'poll' then
    v_options := array(
      select btrim(option)
      from unnest(coalesce(p_options, '{}'::text[])) as option
      where btrim(option) <> ''
    );
    if coalesce(array_length(v_options, 1), 0) < 2 or array_length(v_options, 1) > 6 then
      raise exception 'A poll needs between 2 and 6 options' using errcode = '22023';
    end if;
    if (select count(distinct lower(option)) from unnest(v_options) as option)
        <> array_length(v_options, 1) then
      raise exception 'Poll options must be distinct' using errcode = '22023';
    end if;
    update public.daily_pool_entries
    set title = v_title, options = v_options
    where id = p_entry_id;
  else
    if char_length(v_objective) < 5 or char_length(v_objective) > 140 then
      raise exception 'Objective must be between 5 and 140 characters' using errcode = '22023';
    end if;
    if p_reward is null or p_reward not in (25, 50, 100) then
      raise exception 'Reward must be 25, 50, or 100 Birre' using errcode = '22023';
    end if;
    if v_entry.challenge_form = 'numeric' then
      if v_unit is null or char_length(v_unit) > 20 then
        raise exception 'A numeric objective needs a unit of at most 20 characters'
          using errcode = '22023';
      end if;
      if p_target is null or p_target <= 0 then
        raise exception 'A numeric objective needs a positive target' using errcode = '22023';
      end if;
    else
      if v_unit is not null or p_target is not null then
        raise exception 'A task objective cannot carry a unit or target'
          using errcode = '22023';
      end if;
    end if;
    update public.daily_pool_entries
    set title = v_objective,
        challenge_objective = v_objective,
        challenge_unit = case when v_entry.challenge_form = 'numeric' then v_unit end,
        challenge_target = case when v_entry.challenge_form = 'numeric' then p_target end,
        challenge_reward = p_reward
    where id = p_entry_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Close: one ledger row per creator, 10 Birre per vote received.
-- ---------------------------------------------------------------------------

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
  v_amount integer;
  v_closed_at timestamptz := coalesce(p_closed_at, now());
begin
  select activity.* into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id
  for update;

  if v_activity.id is null or v_activity.status = 'closed' then
    return;
  end if;

  if v_activity.kind = 'poll' then
    select max(counted.votes) into v_max
    from (
      select participation.option_index, count(*)::integer as votes
      from public.daily_participations participation
      where participation.activity_id = p_activity_id
        and participation.option_index is not null
      group by participation.option_index
    ) counted;

    if coalesce(v_max, 0) > 0 then
      select count(*) into v_leaders
      from (
        select participation.option_index, count(*)::integer as votes
        from public.daily_participations participation
        where participation.activity_id = p_activity_id
          and participation.option_index is not null
        group by participation.option_index
      ) counted
      where counted.votes = v_max;

      if v_leaders = 1 then
        select counted.option_index into v_winner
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
            v_user, 25, 'daily_poll_bonus', p_activity_id,
            'Bonus sondaggio', null,
            private.zurich_month_start(v_activity.opens_at)
          );
        end loop;
      end if;
    end if;
  end if;

  if v_activity.kind = 'photo' then
    for v_user in
      select participation.user_id
      from public.daily_participations participation
      where participation.activity_id = p_activity_id
        and participation.guess_month = v_activity.answer_month
        and participation.guess_year = v_activity.answer_year
    loop
      perform private.record_point(
        v_user, 50, 'daily_photo_correct', p_activity_id,
        'Foto del giorno', null,
        private.zurich_month_start(v_activity.opens_at)
      );
    end loop;
  end if;

  if v_activity.kind = 'meme' then
    for v_user, v_amount in
      select meme.user_id, (count(vote.voter_id) * 10)::integer
      from public.daily_memes meme
      left join public.daily_meme_votes vote on vote.meme_id = meme.id
      where meme.activity_id = p_activity_id
      group by meme.user_id
      having count(vote.voter_id) > 0
    loop
      perform private.record_point(
        v_user, v_amount, 'daily_meme_vote', p_activity_id,
        'Meme del giorno', null,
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
-- Read model: memes and votes, with authors hidden until the activity closes.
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
-- 30-day retention for submitted memes; templates stay in the pool.
-- ---------------------------------------------------------------------------

create or replace function public.list_expired_meme_submissions()
returns table (object_path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return query
  select meme.object_path
  from public.daily_memes meme
  join public.daily_activities activity on activity.id = meme.activity_id
  where activity.kind = 'meme'
    and activity.status = 'closed'
    and activity.closed_at + interval '30 days' <= now()
    and meme.object_path is not null;
end;
$$;

create or replace function public.mark_meme_submissions_deleted(p_paths text[])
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

  update public.daily_memes meme
  set object_path = null
  where meme.object_path = any(p_paths)
    and exists (
      select 1 from public.daily_activities activity
      where activity.id = meme.activity_id
        and activity.kind = 'meme'
        and activity.status = 'closed'
        and activity.closed_at + interval '30 days' <= now()
    );
end;
$$;

revoke all on function public.list_expired_meme_submissions() from public, anon, authenticated;
grant execute on function public.list_expired_meme_submissions() to authenticated;
revoke all on function public.mark_meme_submissions_deleted(text[]) from public, anon, authenticated;
grant execute on function public.mark_meme_submissions_deleted(text[]) to authenticated;
