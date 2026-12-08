-- Approved correction of the first published journal. The generator used the
-- exclusive Monday boundary as the last day and wrote "al 7 Dic" instead of the
-- Sunday "6 Dic"; it also wrote Birre amounts as euros. Published journals are
-- otherwise immutable, so this is a one-time, explicitly approved data fix.

update public.cronache
set content = regexp_replace(
  regexp_replace(content, 'al[^[:alnum:]]*7[^[:alnum:]]*dic', 'al 6 dic', 'gi'),
  '€',
  '🍺',
  'g'
)
where week_start = '2026-11-30'
  and status = 'published';
