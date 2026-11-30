-- Birre Calde — streak bonus ledger reason
--
-- A new enum value must be committed before any statement uses it: PostgreSQL
-- refuses to use a freshly added enum value in the same transaction (55P04).
-- Keep this migration separate from the streak logic.

alter type public.point_reason add value if not exists 'streak_bonus';
