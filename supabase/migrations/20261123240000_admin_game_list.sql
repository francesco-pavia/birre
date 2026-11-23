-- Birre Calde — administrators can see started games to void them
--
-- get_my_games() is intentionally scoped to the viewer. Administrators need a
-- separate view of active and closed games so they can exercise void_game().

create or replace function public.list_started_games()
returns table(
  game_id uuid,
  title text,
  kind public.game_kind,
  status public.game_status,
  creator_id uuid,
  participants integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  return query
  select
    game.id,
    game.title,
    game.kind,
    game.status,
    game.creator_id,
    (select count(*)::integer from public.game_participants participant
     where participant.game_id = game.id)
  from public.special_games game
  where game.status in ('active', 'closed')
  order by game.created_at desc;
end;
$$;

revoke all on function public.list_started_games() from public;
grant execute on function public.list_started_games() to authenticated;
