-- Birropoly — early conclusion ranks by total wealth, not just liquid balance.
-- Wealth = liquid Salsicce + mortgage value of owned properties + resale value
-- of Tavoli/Birrifici. Resale uses half the construction cost, matching the
-- sell-back rule already used by birropoly_sell_building().

create or replace function private.birropoly_player_wealth(
  p_game_id uuid,
  p_user uuid
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select player.balance::bigint + coalesce((
    select sum(
      space.price / 2
      + case
          when property.birrificio then (grp.building_cost * 4) / 2
          else (property.tavoli * grp.building_cost) / 2
        end
    )
    from public.birropoly_properties property
    join public.birropoly_spaces space on space.space_index = property.space_index
    left join public.birropoly_groups grp on grp.id = space.group_id
    where property.game_id = p_game_id
      and (property.owner_user_id = p_user
           or (player.team is not null and property.owner_team = player.team))
  ), 0)::bigint
  from public.birropoly_players player
  where player.game_id = p_game_id and player.user_id = p_user;
$$;

revoke all on function private.birropoly_player_wealth(uuid, uuid) from public;
grant execute on function private.birropoly_player_wealth(uuid, uuid) to service_role;
