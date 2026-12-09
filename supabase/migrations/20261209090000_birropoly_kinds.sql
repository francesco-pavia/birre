-- Birropoly — shared enum values.
-- Kept in its own migration because PostgreSQL cannot use a newly added enum
-- value in the transaction that creates it.

alter type public.game_kind add value if not exists 'birropoly';
alter type public.point_reason add value if not exists 'birropoly_conversion';
