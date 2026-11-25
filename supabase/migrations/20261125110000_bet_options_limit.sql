-- Bet creators can add options in the UI; allow up to 12 instead of 6.

create or replace function public.create_bet(
  p_title text,
  p_options text[],
  p_closes_at timestamptz,
  p_invitees uuid[] default '{}'::uuid[],
  p_creator_plays boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_options text[];
  v_game_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Title must be between 3 and 140 characters' using errcode = '22023';
  end if;

  v_options := array(
    select btrim(option)
    from unnest(coalesce(p_options, '{}'::text[])) as option
    where btrim(option) <> ''
  );

  if coalesce(array_length(v_options, 1), 0) < 2 or array_length(v_options, 1) > 12 then
    raise exception 'A bet needs between 2 and 12 options' using errcode = '22023';
  end if;

  if (select count(distinct lower(option)) from unnest(v_options) as option)
      <> array_length(v_options, 1) then
    raise exception 'Bet options must be distinct' using errcode = '22023';
  end if;

  if p_closes_at is null
    or p_closes_at <= now()
    or p_closes_at > now() + interval '7 days'
  then
    raise exception 'Closing time must be within seven days' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title, options, closes_at)
  values ('bet', v_user, v_title, v_options, p_closes_at)
  returning id into v_game_id;

  if p_creator_plays then
    insert into public.game_participants (game_id, user_id)
    values (v_game_id, v_user);
  end if;

  perform private.add_game_invitees(v_game_id, v_user, p_invitees);
  return v_game_id;
end;
$$;
