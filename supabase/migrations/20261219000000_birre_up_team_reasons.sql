-- Birre Up! A Squadre — shared enum values.
-- Kept in its own migration because PostgreSQL cannot use a newly added enum
-- value in the transaction that creates it.

alter type public.point_reason add value if not exists 'birre_up_team_win';
alter type public.point_reason add value if not exists 'birre_up_team_loss';
alter type public.point_reason add value if not exists 'birre_up_team_salsicce';
