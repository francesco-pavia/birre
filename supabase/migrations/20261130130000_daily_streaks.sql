-- Birre Calde — daily participation streaks
--
-- A "serie" is the number of consecutive group-local days with an eligible
-- daily activity on which the member took part. Days with no drawn activity
-- are skipped, and a day with an activity but no participation ends the run.
-- Streaks are derived from existing participation rows instead of a stored
-- counter, so historical data is included without a backfill or drift.
--
-- Participation counts every official action in any of the four formats:
--   * poll vote (a changed vote still counts once),
--   * photo guess (right or wrong),
--   * daily challenge submission (pending or rejected included),
--   * meme submitted or voted.
--
-- At activity close, a member whose streak reaches a multiple of five receives
-- 50 newly credited Birre, keyed by (member, reason, activity) so a retry or a
-- second close cannot pay twice. No bonus is paid retroactively: only an
-- activity closed after this migration can create a ledger row.

-- ---------------------------------------------------------------------------
-- Derived read model
-- ---------------------------------------------------------------------------

create or replace function private.member_streak(
  p_user_id uuid,
  p_as_of_date date default null
)
returns table (current_streak integer, best_streak integer)
language sql
stable
set search_path = ''
as $$
  with bounds as (
    select
      coalesce(p_as_of_date, private.current_zurich_date()) as as_of,
      (
        select private.zurich_date(member.joined_at)
        from public.memberships member
        where member.user_id = p_user_id and member.status = 'active'
      ) as joined_on
  ),
  activity_days as (
    select
      activity.id,
      activity.activity_date,
      activity.status,
      (
        exists (
          select 1 from public.daily_participations participation
          where participation.activity_id = activity.id
            and participation.user_id = p_user_id
        )
        or exists (
          select 1 from public.daily_memes meme
          where meme.activity_id = activity.id and meme.user_id = p_user_id
        )
        or exists (
          select 1 from public.daily_meme_votes vote
          where vote.activity_id = activity.id and vote.voter_id = p_user_id
        )
      ) as participated
    from public.daily_activities activity
    cross join bounds
    where activity.activity_date <= bounds.as_of
      and (bounds.joined_on is null or activity.activity_date >= bounds.joined_on)
  ),
  counted as (
    select activity_days.*
    from activity_days
    cross join bounds
    where not (
      activity_days.status = 'open'
      and not activity_days.participated
      and activity_days.activity_date = bounds.as_of
    )
  ),
  marked as (
    select
      counted.activity_date,
      counted.participated,
      (sum(case when counted.participated then 0 else 1 end)
        over (order by counted.activity_date rows between unbounded preceding and current row))::integer
        as run_id
    from counted
  ),
  runs as (
    select run_id, count(*)::integer as length, max(activity_date) as last_day
    from marked
    where participated
    group by run_id
  ),
  last_counted as (
    select max(activity_date) as day from counted
  )
  select
    coalesce(
      (
        select runs.length
        from marked
        join runs on runs.run_id = marked.run_id
        cross join last_counted
        where marked.activity_date = last_counted.day
          and marked.participated
      ),
      0
    ) as current_streak,
    coalesce((select max(runs.length) from runs), 0) as best_streak;
$$;

revoke all on function private.member_streak(uuid, date) from public;
grant execute on function private.member_streak(uuid, date) to service_role;

-- ---------------------------------------------------------------------------
-- Idempotent award at activity close
-- ---------------------------------------------------------------------------

create or replace function private.apply_streak_bonus(
  p_activity_id uuid,
  p_activity_date date,
  p_opens_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_length integer;
begin
  for v_user in
    select participation.user_id
    from public.daily_participations participation
    where participation.activity_id = p_activity_id
    union
    select meme.user_id
    from public.daily_memes meme
    where meme.activity_id = p_activity_id
    union
    select vote.voter_id
    from public.daily_meme_votes vote
    where vote.activity_id = p_activity_id
  loop
    select streak.current_streak into v_length
    from private.member_streak(v_user, p_activity_date) streak;

    if coalesce(v_length, 0) > 0 and v_length % 5 = 0 then
      perform private.record_point(
        v_user,
        50,
        'streak_bonus',
        p_activity_id,
        format('Serie di %s giorni di fila', v_length),
        null,
        private.zurich_month_start(p_opens_at)
      );
    end if;
  end loop;
end;
$$;

revoke all on function private.apply_streak_bonus(uuid, date, timestamptz) from public;
grant execute on function private.apply_streak_bonus(uuid, date, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Group profile: expose the two numbers alongside participation counts
-- ---------------------------------------------------------------------------

create or replace function public.get_member_profile(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_month date := private.current_season_month();
  v_profile public.profiles%rowtype;
  v_membership public.memberships%rowtype;
  v_score bigint;
  v_position integer;
  v_team public.team_name;
  v_badges jsonb;
  v_participation jsonb;
  v_current_streak integer;
  v_best_streak integer;
begin
  if v_viewer is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select profile.*
  into v_profile
  from public.profiles profile
  where profile.id = p_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = '22023';
  end if;

  select membership.*
  into v_membership
  from public.memberships membership
  where membership.user_id = p_user_id
    and membership.status = 'active';

  if not found then
    raise exception 'Profile not available' using errcode = '42501';
  end if;

  select coalesce(sum(transaction.amount), 0)::bigint
  into v_score
  from public.point_transactions transaction
  where transaction.user_id = p_user_id
    and transaction.season_month = v_month;

  select ranked.position
  into v_position
  from (
    select member.user_id,
           dense_rank() over (
             order by coalesce(sum(transaction.amount), 0) desc
           ) as position
    from public.memberships member
    left join public.point_transactions transaction
      on transaction.user_id = member.user_id
      and transaction.season_month = v_month
    where member.status = 'active'
    group by member.user_id
  ) ranked
  where ranked.user_id = p_user_id;

  select assignment.team
  into v_team
  from public.team_assignments assignment
  join public.team_weeks week on week.id = assignment.team_week_id
  where assignment.user_id = p_user_id
    and week.starts_at <= now()
    and week.ends_at > now()
  order by week.starts_at desc
  limit 1;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'seasonMonth', badge.season_month,
      'position', badge.position,
      'score', badge.score
    )
    order by badge.season_month desc
  ), '[]'::jsonb)
  into v_badges
  from public.season_badges badge
  where badge.user_id = p_user_id;

  select streak.current_streak, streak.best_streak
  into v_current_streak, v_best_streak
  from private.member_streak(p_user_id) streak;

  select jsonb_build_object(
    'daily', (
      select count(*)::integer from public.daily_participations participation
      where participation.user_id = p_user_id
    ),
    'teamContributions', (
      select count(*)::integer from public.team_challenge_contributions contribution
      where contribution.user_id = p_user_id
        and contribution.review_status = 'approved'
    ),
    'games', (
      select count(distinct participant.game_id)::integer
      from public.game_participants participant
      where participant.user_id = p_user_id
    ),
    'streak', jsonb_build_object(
      'current', coalesce(v_current_streak, 0),
      'best', coalesce(v_best_streak, 0)
    )
  )
  into v_participation;

  return jsonb_build_object(
    'id', v_profile.id,
    'displayName', v_profile.display_name,
    'nickname', v_profile.nickname,
    'bio', v_profile.bio,
    'avatarPath', v_profile.avatar_path,
    'role', v_membership.role::text,
    'joinedAt', v_membership.joined_at,
    'score', v_score,
    'position', coalesce(v_position, 0),
    'team', v_team,
    'badges', v_badges,
    'participation', v_participation
  );
end;
$$;

revoke all on function public.get_member_profile(uuid) from public;
grant execute on function public.get_member_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Close hook: derived streak is paid once per member and activity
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

  perform private.apply_streak_bonus(
    p_activity_id, v_activity.activity_date, v_activity.opens_at
  );

  update public.daily_activities
  set status = 'closed', closed_at = v_closed_at
  where id = p_activity_id;
end;
$$;
