-- Birre Calde — Ruota della Fortuna giornaliera
--
-- One spin per member every 24 hours, independent of calendar days. The balance
-- is the member's CURRENT MONTHLY Birre (the same figure shown on Home and in
-- the monthly leaderboard), so every movement is written to the append-only
-- ledger in the active Zurich season.
--
-- Security model:
--   * The result, its probability and the balance are computed only here, from
--     a cryptographically secure roll; the client never submits any of them.
--   * A transaction advisory lock per member serialises overlapping requests,
--     and the 24-hour cooldown is checked while that lock is held.
--   * Every spin writes one ledger row keyed by the spin id, so retries and
--     duplicate requests cannot pay twice.

alter type public.point_reason add value if not exists 'wheel_fortune';

create type public.fortune_outcome as enum (
  'double',
  'jackpot',
  'plus50',
  'plus25',
  'plus10',
  'minus10',
  'minus25',
  'minus50',
  'half',
  'bankrupt'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.daily_wheel_spins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  spun_at timestamptz not null default now(),
  outcome public.fortune_outcome not null,
  probability numeric(6,5) not null,
  balance_before bigint not null,
  balance_after bigint not null,
  delta integer not null,
  roll numeric(20,19) not null,
  next_spin_at timestamptz not null,
  constraint daily_wheel_spins_probability check (probability > 0 and probability <= 1),
  constraint daily_wheel_spins_roll check (roll >= 0 and roll < 1),
  constraint daily_wheel_spins_delta check (delta between -1000000 and 1000000),
  constraint daily_wheel_spins_balance check (balance_after = balance_before + delta),
  constraint daily_wheel_spins_cooldown check (next_spin_at > spun_at)
);

create index daily_wheel_spins_user_spun_idx
  on public.daily_wheel_spins (user_id, spun_at desc);

-- No client can write this table: RLS is SELECT-only and all inserts go through
-- the trusted RPC. The audit trail itself lives in the append-only ledger, so
-- cascade deletion of a removed member's auth user is not blocked here.

-- ---------------------------------------------------------------------------
-- Rules shared by the RPC and the tests
-- ---------------------------------------------------------------------------

-- d(B) = 0.05 * max(0, 1 - B/1000), capped at 0.05 for negative balances.
-- Constant probabilities sum to 1 and the +50/-50 adjustment cancels, so all
-- ten outcomes always total exactly 100%.
create or replace function private.fortune_probability(
  p_balance bigint,
  p_outcome public.fortune_outcome
)
returns numeric
language sql
immutable
set search_path = ''
as $$
  with adjustment as (
    select 0.05 * least(1::numeric, greatest(0::numeric, 1::numeric - p_balance::numeric / 1000)) as value
  )
  select case p_outcome
    when 'double' then 0.02
    when 'jackpot' then 0.02
    when 'plus50' then 0.07 + adjustment.value
    when 'plus25' then 0.15
    when 'plus10' then 0.20
    when 'minus10' then 0.20
    when 'minus25' then 0.15
    when 'minus50' then 0.15 - adjustment.value
    when 'half' then 0.03
    when 'bankrupt' then 0.01
  end
  from adjustment;
$$;

revoke all on function private.fortune_probability(bigint, public.fortune_outcome) from public;
grant execute on function private.fortune_probability(bigint, public.fortune_outcome) to service_role;

-- Monthly balance, summed from the ledger so other awards are included.
create or replace function private.fortune_balance(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(transaction.amount), 0)::bigint
  from public.point_transactions transaction
  where transaction.user_id = p_user
    and transaction.season_month = private.current_season_month();
$$;

revoke all on function private.fortune_balance(uuid) from public;
grant execute on function private.fortune_balance(uuid) to service_role;

-- x0.5 rounds to the nearest integer (51 -> 26; -51 -> -26). Bankruptcy sets
-- the monthly balance to zero, including when the balance is negative.
create or replace function private.fortune_delta(p_balance bigint, p_outcome public.fortune_outcome)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case p_outcome
    when 'double' then p_balance
    when 'jackpot' then 200
    when 'plus50' then 50
    when 'plus25' then 25
    when 'plus10' then 10
    when 'minus10' then -10
    when 'minus25' then -25
    when 'minus50' then -50
    when 'half' then round(p_balance::numeric / 2)::bigint - p_balance
    when 'bankrupt' then -p_balance
  end;
$$;

revoke all on function private.fortune_delta(bigint, public.fortune_outcome) from public;
grant execute on function private.fortune_delta(bigint, public.fortune_outcome) to service_role;

-- Visual order of the ten wheel slices; the UI uses the same order.
create or replace function private.fortune_segment(p_outcome public.fortune_outcome)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_outcome
    when 'double' then 0
    when 'jackpot' then 1
    when 'plus50' then 2
    when 'plus25' then 3
    when 'plus10' then 4
    when 'minus10' then 5
    when 'minus25' then 6
    when 'minus50' then 7
    when 'half' then 8
    when 'bankrupt' then 9
  end;
$$;

revoke all on function private.fortune_segment(public.fortune_outcome) from public;
grant execute on function private.fortune_segment(public.fortune_outcome) to service_role;

-- ---------------------------------------------------------------------------
-- Public entry point
-- ---------------------------------------------------------------------------

create or replace function public.spin_daily_wheel()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_now timestamptz := now();
  v_last record;
  v_balance bigint;
  v_roll numeric(20,19);
  v_cumulative numeric(6,5) := 0;
  v_outcome public.fortune_outcome;
  v_probability numeric(6,5);
  v_delta bigint;
  v_spin_id uuid;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;

  -- Serialise spins by member: parallel requests must not both pass the
  -- cooldown check or spend two ledger movements.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0::bigint));

  select spin.next_spin_at
  into v_last
  from public.daily_wheel_spins spin
  where spin.user_id = v_user
  order by spin.spun_at desc
  limit 1;

  if found and v_now < v_last.next_spin_at then
    raise exception 'Giro giornaliero non disponibile' using errcode = 'P0001';
  end if;

  v_balance := private.fortune_balance(v_user);

  -- 64 cryptographically secure random bits mapped onto [0, 1).
  v_roll := (
    ('x' || encode(extensions.gen_random_bytes(8), 'hex'))::bit(64)::bigint::numeric
    + 9223372036854775808::numeric
  ) / 18446744073709551616::numeric;

  -- Cumulative thresholds in the same order as the wheel slices.
  v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'double');
  if v_roll < v_cumulative then
    v_outcome := 'double';
  else
    v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'jackpot');
    if v_roll < v_cumulative then
      v_outcome := 'jackpot';
    else
      v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'plus50');
      if v_roll < v_cumulative then
        v_outcome := 'plus50';
      else
        v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'plus25');
        if v_roll < v_cumulative then
          v_outcome := 'plus25';
        else
          v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'plus10');
          if v_roll < v_cumulative then
            v_outcome := 'plus10';
          else
            v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'minus10');
            if v_roll < v_cumulative then
              v_outcome := 'minus10';
            else
              v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'minus25');
              if v_roll < v_cumulative then
                v_outcome := 'minus25';
              else
                v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'minus50');
                if v_roll < v_cumulative then
                  v_outcome := 'minus50';
                else
                  v_cumulative := v_cumulative + private.fortune_probability(v_balance, 'half');
                  if v_roll < v_cumulative then
                    v_outcome := 'half';
                  else
                    v_outcome := 'bankrupt';
                  end if;
                end if;
              end if;
            end if;
          end if;
        end if;
      end if;
    end if;
  end if;

  v_probability := private.fortune_probability(v_balance, v_outcome);
  v_delta := private.fortune_delta(v_balance, v_outcome);

  -- The ledger allows +/- 1,000,000 per movement. Refuse before writing
  -- anything, so a rejected spin does not start a cooldown.
  if v_delta is null or abs(v_delta) > 1000000 then
    raise exception 'Movimento Ruota fuori intervallo' using errcode = '22023';
  end if;

  insert into public.daily_wheel_spins (
    user_id, spun_at, outcome, probability, balance_before, balance_after,
    delta, roll, next_spin_at
  )
  values (
    v_user, v_now, v_outcome, v_probability, v_balance,
    (v_balance + v_delta)::bigint, v_delta::integer, v_roll,
    v_now + interval '24 hours'
  )
  returning id into v_spin_id;

  -- A zero delta (for example bankruptcy at zero) needs no ledger row; the
  -- spin itself is the auditable record.
  if v_delta <> 0 then
    perform private.record_point(
      v_user, v_delta::integer, 'wheel_fortune', v_spin_id,
      'Ruota della Fortuna', null, null
    );
  end if;

  return jsonb_build_object(
    'id', v_spin_id,
    'outcome', v_outcome::text,
    'segmentIndex', private.fortune_segment(v_outcome),
    'probability', v_probability,
    'balanceBefore', v_balance,
    'balanceAfter', v_balance + v_delta,
    'delta', v_delta,
    'spunAt', v_now,
    'nextSpinAt', v_now + interval '24 hours'
  );
end;
$$;

revoke all on function public.spin_daily_wheel() from public;
grant execute on function public.spin_daily_wheel() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.daily_wheel_spins enable row level security;

revoke all on table public.daily_wheel_spins from anon, authenticated;
grant select on table public.daily_wheel_spins to authenticated;

create policy daily_wheel_spins_select_own on public.daily_wheel_spins
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select private.is_active_member())
  );
