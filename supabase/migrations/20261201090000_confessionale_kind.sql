-- Birre Calde — Confessionale degli Ubriachi: enum values.
--
-- Kept in its own migration because PostgreSQL cannot reference a newly added
-- enum value from a function defined in the same migration.

alter type public.game_kind add value if not exists 'confessionale';
alter type public.point_reason add value if not exists 'confessionale_prize';
