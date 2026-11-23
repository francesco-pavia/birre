-- Birre Calde — a missing head-to-head result forfeits the award
--
-- A team without an approved result earns no head-to-head points, even when the
-- other team reported zero. A tie is only possible when both teams reported the
-- same number. A week where neither team reported anything still pays nothing.
--
-- The applied migrations are immutable; this re-creates finalize_team_week with
-- the corrected decision rules. Grants and the rest of the function are intact.

create or replace function private.finalize_team_week(
  p_week_id uuid,
  p_now timestamptz default now(),
  p_season_month date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.team_weeks%rowtype;
  v_challenge public.team_week_challenges%rowtype;
  v_birre integer;
  v_salsicce integer;
  v_birre_result numeric;
  v_salsicce_result numeric;
  v_season date;
  v_assignment record;
begin
  select *
  into v_week
  from public.team_weeks
  where id = p_week_id
  for update;

  if not found then
    raise exception 'Team week not found' using errcode = 'P0002';
  end if;

  if v_week.status = 'finalized' then
    return;
  end if;

  if v_week.ends_at > p_now then
    raise exception 'Team week has not ended' using errcode = '22023';
  end if;

  -- The scheduled distribution is Monday 00:00, when the week ends. Anchor the
  -- season to that instant so a late retry cannot move the reward to a later
  -- month.
  v_season := coalesce(p_season_month, private.zurich_month_start(v_week.ends_at));

  -- Head-to-head: an unreported result forfeits the award; a tie requires two
  -- reported, equal numbers.
  select challenge.*
  into v_challenge
  from public.team_week_challenges challenge
  where challenge.team_week_id = p_week_id
    and challenge.kind = 'head_to_head';

  if v_challenge.team_week_id is not null then
    select max(submission.result_value)
    into v_birre_result
    from public.team_challenge_submissions submission
    where submission.team_week_id = p_week_id
      and submission.kind = 'head_to_head'
      and submission.team = 'birre'
      and submission.review_status = 'approved';

    select max(submission.result_value)
    into v_salsicce_result
    from public.team_challenge_submissions submission
    where submission.team_week_id = p_week_id
      and submission.kind = 'head_to_head'
      and submission.team = 'salsicce'
      and submission.review_status = 'approved';

    if v_birre_result is not null or v_salsicce_result is not null then
      if v_birre_result is not null and v_salsicce_result is null then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      elsif v_salsicce_result is not null and v_birre_result is null then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      elsif v_birre_result > v_salsicce_result then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      elsif v_salsicce_result > v_birre_result then
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values (
          p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id,
          'Testa a testa vinto'
        )
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      else
        insert into public.team_score_transactions (
          team_week_id, team, points, reason, source_id, note
        )
        values
          (p_week_id, 'birre', 200, 'head_to_head', v_challenge.pool_entry_id, 'Pareggio'),
          (p_week_id, 'salsicce', 200, 'head_to_head', v_challenge.pool_entry_id, 'Pareggio')
        on conflict (team_week_id, team, reason) where reason <> 'correction' do nothing;
      end if;
    end if;
  end if;

  select
    coalesce(sum(t.points) filter (where t.team = 'birre'), 0)::integer,
    coalesce(sum(t.points) filter (where t.team = 'salsicce'), 0)::integer
  into v_birre, v_salsicce
  from public.team_score_transactions t
  where t.team_week_id = p_week_id;

  perform private.ensure_season(v_season);

  for v_assignment in
    select a.user_id, a.team
    from public.team_assignments a
    where a.team_week_id = p_week_id
  loop
    perform private.record_point(
      v_assignment.user_id,
      case v_assignment.team when 'birre' then v_birre else v_salsicce end,
      'team_week_reward',
      p_week_id,
      null,
      null,
      v_season
    );
  end loop;

  update public.team_weeks
  set status = 'finalized',
      finalized_at = p_now
  where id = p_week_id;
end;
$$;
