-- Ruota della Fortuna: alternate gains and losses/special slices around the
-- wheel. The visual order and the server-assigned slice index must stay in
-- sync: this replaces private.fortune_segment() only, so stored spins keep
-- their recorded outcome and probability unchanged.

create or replace function private.fortune_segment(p_outcome public.fortune_outcome)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_outcome
    when 'double' then 0
    when 'minus10' then 1
    when 'plus50' then 2
    when 'minus25' then 3
    when 'jackpot' then 4
    when 'minus50' then 5
    when 'plus25' then 6
    when 'half' then 7
    when 'plus10' then 8
    when 'bankrupt' then 9
  end;
$$;

revoke all on function private.fortune_segment(public.fortune_outcome) from public;
grant execute on function private.fortune_segment(public.fortune_outcome) to service_role;
