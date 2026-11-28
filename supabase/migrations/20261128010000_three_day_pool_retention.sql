-- Birre Calde — shorten withdrawn pool retention to three days
--
-- A withdrawn proposal that was never drawn is deleted three days after
-- withdrawal instead of seven. Drawn entries stay for history.

create or replace function public.prune_withdrawn_pool_entries()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.daily_pool_entries
  where status = 'withdrawn'
    and drawn_cycle is null
    and withdrawn_at is not null
    and withdrawn_at < now() - interval '3 days';

  delete from public.team_challenge_entries
  where status = 'withdrawn'
    and drawn_cycle is null
    and withdrawn_at is not null
    and withdrawn_at < now() - interval '3 days';
end;
$$;

revoke all on function public.prune_withdrawn_pool_entries() from public, anon, authenticated;
grant execute on function public.prune_withdrawn_pool_entries() to postgres;
