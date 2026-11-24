-- New enum values must be committed before any statement uses them: Postgres
-- rejects using a value added earlier in the same transaction (SQLSTATE 55P04).

alter type public.daily_activity_kind add value if not exists 'meme';
alter type public.point_reason add value if not exists 'daily_meme_vote';
