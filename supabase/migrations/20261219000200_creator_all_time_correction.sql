-- Birre Calde — one-time all-time fairness correction for the Creator
--
-- The all-time leaderboard sums the whole append-only Birre ledger, so the
-- Creator's November 2026 season (840 Birre, earned before the other members
-- joined) made that standing unfair. This migration books a single negative
-- administrator adjustment into that already-closed season, zeroing it and
-- leaving the active December season at 15 Birre. No leaderboard logic, season
-- badge, or other member's data changes; the November badge stays as issued.
--
-- The guards keep the correction specific to the documented production state
-- and make it a no-op on a freshly migrated local or CI database.

do $$
declare
  v_creator uuid;
  v_november_total integer;
  v_note text := 'Rettifica una tantum: Birre del novembre 2026 guadagnate prima dell''ingresso degli altri membri';
begin
  select m.user_id
  into v_creator
  from public.memberships m
  where m.role = 'creator'
    and m.status = 'active';

  if v_creator is null then
    return;
  end if;

  if not exists (
    select 1
    from public.seasons s
    where s.month_start = date '2026-11-01'
      and s.status = 'closed'
  ) then
    return;
  end if;

  select coalesce(sum(t.amount), 0)::integer
  into v_november_total
  from public.point_transactions t
  where t.user_id = v_creator
    and t.season_month = date '2026-11-01';

  if v_november_total <> 840 then
    return;
  end if;

  if exists (
    select 1
    from public.point_transactions t
    where t.user_id = v_creator
      and t.reason = 'admin_adjustment'::public.point_reason
      and t.note = v_note
  ) then
    return;
  end if;

  insert into public.point_transactions (
    user_id, amount, reason, season_month, note, created_by
  )
  values (
    v_creator, -v_november_total, 'admin_adjustment', date '2026-11-01', v_note, v_creator
  );
end $$;
