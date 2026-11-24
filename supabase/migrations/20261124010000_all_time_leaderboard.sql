-- All-time individual standings over the full Birre ledger.
-- Mirrors the monthly leaderboard but without a season filter.

create or replace function public.get_all_time_leaderboard()
returns table (
  user_id uuid,
  display_name text,
  score bigint,
  "position" bigint,
  is_viewer boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  return query
  with scored as (
    select
      m.user_id,
      p.display_name,
      coalesce(sum(pt.amount), 0)::bigint as score
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    left join public.point_transactions pt on pt.user_id = m.user_id
    where m.status = 'active'
    group by m.user_id, p.display_name
  ),
  ranked as (
    select
      scored.user_id,
      scored.display_name,
      scored.score,
      dense_rank() over (order by scored.score desc) as rank_position
    from scored
  )
  select
    ranked.user_id,
    ranked.display_name,
    ranked.score,
    ranked.rank_position as "position",
    ranked.user_id = (select auth.uid())
  from ranked
  order by ranked.rank_position, ranked.display_name;
end;
$$;

revoke all on function public.get_all_time_leaderboard() from public;
grant execute on function public.get_all_time_leaderboard() to authenticated;
