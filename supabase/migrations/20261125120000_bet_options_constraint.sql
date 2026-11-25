-- The create_bet function was raised to 12 options, but the table check still
-- capped at 6. Align the table constraint with the function.

alter table public.special_games
  drop constraint if exists special_games_options;

alter table public.special_games
  add constraint special_games_options check (
    case
      when kind = 'bet' then
        options is not null and coalesce(array_length(options, 1), 0) between 2 and 12
        and closes_at is not null
      else options is null and closes_at is null
    end
  );
