-- Birre Calde — profile photos and public member profile view
--
-- Profile photos are stored in a private bucket. Only the server can upload,
-- sign and delete them; the owner's `avatar_path` remains the only write the
-- client makes, protected by the existing owner-only RLS policy.
--
-- get_member_profile() returns only data the group is allowed to see. Email,
-- account metadata and the private Birre ledger are never included.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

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
