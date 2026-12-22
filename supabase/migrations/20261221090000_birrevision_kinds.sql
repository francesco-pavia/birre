-- Birrevision — enum values in their own migration. PostgreSQL cannot use a
-- newly added enum value in the transaction that creates it.
alter type public.game_kind add value if not exists 'birrevision';
alter type public.point_reason add value if not exists 'birrevision_conversion';
