-- Secret Santa is a fourth special game. Add its enum values in their own
-- migration so later functions can safely reference them in the same file.

alter type public.game_kind add value if not exists 'secret_santa';
alter type public.point_reason add value if not exists 'secret_santa_prize';
