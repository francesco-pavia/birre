-- The closing time is the automatic deadline, not a lock: the creator may
-- close betting early with the "Chiudi le puntate" control.

create or replace function public.close_bet(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.special_games%rowtype;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  select game.*
  into v_game
  from public.special_games game
  where game.id = p_game_id
  for update;

  if v_game.id is null or v_game.creator_id <> v_user then
    raise exception 'Only the creator can close the bet' using errcode = '42501';
  end if;

  if v_game.status <> 'active' then
    raise exception 'The bet is not open' using errcode = '55000';
  end if;

  update public.special_games
  set status = 'closed', closed_at = now()
  where id = p_game_id;
end;
$$;
