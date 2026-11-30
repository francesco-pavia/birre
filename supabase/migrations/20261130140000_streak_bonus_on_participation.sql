-- Birre Calde — pay the streak bonus when the fifth day is completed
--
-- The bonus is now credited by trusted AFTER INSERT triggers on the four
-- participation paths, so the member sees the Birre as soon as the streak
-- reaches 5/5. The ledger key (member, reason, activity) still prevents a
-- second participation the same day, a retry, or an activity close from
-- paying twice. Historical participations do not fire these triggers, so the
-- no-retroactive-payment decision is preserved.

create or replace function private.record_streak_milestone(
  p_user_id uuid,
  p_activity_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity public.daily_activities;
  v_length integer;
begin
  select activity.* into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id;

  if v_activity.id is null then
    return;
  end if;

  select streak.current_streak into v_length
  from private.member_streak(p_user_id, v_activity.activity_date) streak;

  if coalesce(v_length, 0) > 0 and v_length % 5 = 0 then
    perform private.record_point(
      p_user_id,
      50,
      'streak_bonus',
      p_activity_id,
      format('Serie di %s giorni di fila', v_length),
      null,
      private.zurich_month_start(v_activity.opens_at)
    );
  end if;
end;
$$;

revoke all on function private.record_streak_milestone(uuid, uuid) from public, anon, authenticated;

-- One trigger function per participation table: the member column differs.
create or replace function private.streak_from_participation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.record_streak_milestone(NEW.user_id, NEW.activity_id);
  return null;
end;
$$;

create or replace function private.streak_from_meme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.record_streak_milestone(NEW.user_id, NEW.activity_id);
  return null;
end;
$$;

create or replace function private.streak_from_meme_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.record_streak_milestone(NEW.voter_id, NEW.activity_id);
  return null;
end;
$$;

revoke all on function private.streak_from_participation() from public, anon, authenticated;
revoke all on function private.streak_from_meme() from public, anon, authenticated;
revoke all on function private.streak_from_meme_vote() from public, anon, authenticated;

create trigger streak_bonus_daily_participations
  after insert on public.daily_participations
  for each row execute function private.streak_from_participation();

create trigger streak_bonus_daily_memes
  after insert on public.daily_memes
  for each row execute function private.streak_from_meme();

create trigger streak_bonus_daily_meme_votes
  after insert on public.daily_meme_votes
  for each row execute function private.streak_from_meme_vote();

-- ---------------------------------------------------------------------------
-- The close hook is no longer needed: remove it and the helper it called.
-- ---------------------------------------------------------------------------

drop function if exists private.apply_streak_bonus(uuid, date, timestamptz);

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
