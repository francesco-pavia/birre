-- Let Creator/Administrators refine a generated journal before publishing it.
-- Only unpublished drafts can be edited; the generated text is never silently
-- replaced after a journal has gone live.

create or replace function public.update_cronache_draft_content(
  p_week_start date,
  p_content text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono modificare le Cronache';
  end if;

  if char_length(btrim(p_content)) not between 1 and 12000 then
    raise exception 'Contenuto della cronaca non valido';
  end if;

  update public.cronache
    set content = btrim(p_content)
    where week_start = p_week_start
      and status = 'draft';

  if not found then
    raise exception 'Nessuna bozza da modificare per questa settimana';
  end if;
end;
$$;

revoke all on function public.update_cronache_draft_content(date, text) from public, anon;
grant execute on function public.update_cronache_draft_content(date, text) to authenticated;
