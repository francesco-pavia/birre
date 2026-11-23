-- Birre Calde — fix challenge review enum assignment
--
-- review_daily_challenge built its CASE expression as plain text, so assigning
-- it to the challenge_review_status column failed with 42804 at runtime. The
-- applied migration is immutable; this correction re-creates the function with
-- explicit enum casts. Grants are repeated so the security boundary is clear.

create or replace function public.review_daily_challenge(
  p_activity_id uuid,
  p_user_id uuid,
  p_approved boolean,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := (select auth.uid());
  v_activity public.daily_activities;
  v_participation public.daily_participations;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_reviewer is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  if p_approved is null then
    raise exception 'A review decision is required' using errcode = '22023';
  end if;

  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Review note must be at most 500 characters' using errcode = '22023';
  end if;

  select activity.*
  into v_activity
  from public.daily_activities activity
  where activity.id = p_activity_id;

  if v_activity.id is null or v_activity.kind <> 'custom' then
    raise exception 'Challenge not found' using errcode = '22023';
  end if;

  select participation.*
  into v_participation
  from public.daily_participations participation
  where participation.activity_id = p_activity_id
    and participation.user_id = p_user_id
  for update;

  if v_participation.activity_id is null then
    raise exception 'Submission not found' using errcode = '22023';
  end if;

  if v_participation.review_status <> 'pending' then
    raise exception 'Submission already reviewed' using errcode = '22023';
  end if;

  update public.daily_participations
  set review_status = case
        when p_approved then 'approved'::public.challenge_review_status
        else 'rejected'::public.challenge_review_status
      end,
      reviewed_by = v_reviewer,
      reviewed_at = now(),
      review_note = v_note
  where activity_id = p_activity_id
    and user_id = p_user_id;

  if p_approved then
    perform private.record_point(
      p_user_id,
      v_activity.challenge_reward,
      'daily_custom_reward',
      p_activity_id,
      'Sfida del giorno',
      v_reviewer,
      private.zurich_month_start(v_activity.opens_at)
    );
  end if;
end;
$$;

revoke all on function public.review_daily_challenge(uuid, uuid, boolean, text) from public;
grant execute on function public.review_daily_challenge(uuid, uuid, boolean, text) to authenticated;
