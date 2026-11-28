-- Birre Calde — Intesa vincente: enum values only.
--
-- Kept separate from the feature migration so the later functions can reference
-- the new enum values in the same transaction that creates them.

alter type public.game_kind add value if not exists 'intesa_vincente';
alter type public.point_reason add value if not exists 'intesa_vincente_prize';
