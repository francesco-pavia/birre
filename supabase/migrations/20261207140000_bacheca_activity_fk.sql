-- Correction to 20261207120000: a board entry should outlive the daily
-- activity it came from. The QA harness and ordinary history cleanup may delete
-- a daily_activities row; the board row keeps its image, caption and date and
-- simply loses the source activity reference.

alter table public.memory_board_photos
  drop constraint memory_board_photos_source_activity_id_fkey;

alter table public.memory_board_photos
  add constraint memory_board_photos_source_activity_id_fkey
  foreign key (source_activity_id)
  references public.daily_activities (id)
  on delete set null;
