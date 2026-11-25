-- Allow admins to record when they last opened Gestione, for the review badge.

alter table public.section_reads
  drop constraint if exists section_reads_section_check;

alter table public.section_reads
  add constraint section_reads_section_check check (section in ('events', 'admin'));
