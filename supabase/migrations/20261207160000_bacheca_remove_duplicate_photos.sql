-- Approved one-time cleanup of board rows created before the dedupe trigger.
-- A photo that was drawn several times as Foto del giorno produced one row per
-- draw. Keep the earliest row for each stored image (its first appearance on
-- the board) and remove the later duplicates. No Storage objects are deleted:
-- every removed row points at an image still referenced by the kept row.

delete from public.memory_board_photos board
using (
  select
    id,
    row_number() over (
      partition by object_path
      order by created_at, id
    ) as rank_in_path
  from public.memory_board_photos
) ranked
where board.id = ranked.id
  and ranked.rank_in_path > 1;
