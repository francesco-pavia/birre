-- Birre Up! A Squadre — open lobby discovery and joining without a code.
-- The room code stays internal; any member with a weekly team assignment can
-- join an open room directly.

create or replace function public.birre_up_open_matches()
returns table (
  match_id uuid,
  host_id uuid,
  duration_seconds integer,
  player_count integer,
  created_at timestamptz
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
  select
    match.id,
    match.host_id,
    match.duration_seconds,
    (select count(*)::integer from public.birre_up_match_players player where player.match_id = match.id),
    match.created_at
  from public.birre_up_matches match
  where match.status = 'lobby'
  order by match.created_at desc;
end;
$$;

revoke all on function public.birre_up_open_matches() from public;
grant execute on function public.birre_up_open_matches() to authenticated;

create or replace function public.birre_up_join_match_by_id(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  select match.code into v_code from public.birre_up_matches match where match.id = p_match_id;
  if v_code is null then
    raise exception 'Match not available' using errcode = '22023';
  end if;
  return public.birre_up_join_match(v_code);
end;
$$;

revoke all on function public.birre_up_join_match_by_id(uuid) from public;
grant execute on function public.birre_up_join_match_by_id(uuid) to authenticated;
