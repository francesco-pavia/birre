-- Track when a member last opened /cronache so the journal icon can show an
-- internal badge for journals published afterwards.

alter table public.section_reads
  drop constraint if exists section_reads_section_check;

alter table public.section_reads
  add constraint section_reads_section_check check (section in ('events', 'admin', 'cronache'));
