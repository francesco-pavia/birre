-- Birrevision: show only active rooms in a member's game list. Finished,
-- cancelled and voided games stay in the authoritative tables for leaderboard
-- and auditing, but are no longer presented as playable history.

create or replace function public.birrevision_list_my_games()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', game.game_id,
    'code', game.room_code,
    'title', game.title,
    'phase', game.phase,
    'roundsTotal', game.rounds_total,
    'hostId', game.host_id,
    'createdAt', game.created_at
  ) order by game.created_at desc), '[]'::jsonb)
  from public.birrevision_games game
  where game.phase in ('lobby', 'playing', 'paused')
    and (select private.birrevision_is_player(game.game_id));
$$;

revoke all on function public.birrevision_list_my_games() from public;
grant execute on function public.birrevision_list_my_games() to authenticated;
