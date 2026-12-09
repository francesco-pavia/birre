-- Birropoly leaderboard: total Birre converted from Salsicce by each active
-- member, plus the number of completed matches.

create or replace function public.birropoly_leaderboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', member.user_id,
      'displayName', coalesce(profile.display_name, 'Membro'),
      'birre', coalesce((
        select sum(reward.birre_awarded)
        from public.birropoly_rewards reward
        where reward.user_id = member.user_id
      ), 0),
      'matches', (
        select count(distinct reward.game_id)
        from public.birropoly_rewards reward
        where reward.user_id = member.user_id
      )
    ) order by coalesce((
      select sum(reward.birre_awarded)
      from public.birropoly_rewards reward
      where reward.user_id = member.user_id
    ), 0) desc, member.user_id)
    from public.memberships member
    left join public.profiles profile on profile.id = member.user_id
    where member.status = 'active'
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.birropoly_leaderboard() from public;
grant execute on function public.birropoly_leaderboard() to authenticated;
