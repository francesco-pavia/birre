-- Ruota della Fortuna giornaliera: probabilities, expected value, all outcomes,
-- 24-hour cooldown, RLS and idempotent ledger writes (pgTAP).
-- Run with: supabase test db
--
-- The whole file runs in one transaction and rolls back.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, reauthentication_token
)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'creator@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member2@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null),
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'outsider@example.com', '', now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), null, null, null, null, null, null);

create or replace function public.test_claims(p_user_id uuid, p_email text)
returns void
language sql
as $$
  select set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', p_user_id,
      'email', p_email,
      'role', 'authenticated'
    )::text,
    true
  );
$$;

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla');

insert into public.memberships (user_id, role, status, joined_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', now() - interval '30 days'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', now() - interval '30 days'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active', now() - interval '30 days');

select private.ensure_season(private.current_season_month());
select private.ensure_season((private.current_season_month() - interval '1 month')::date);

-- Bruno starts the month at 500; Carla at zero.
insert into public.point_transactions (user_id, amount, reason, season_month, note)
values
  ('22222222-2222-2222-2222-222222222222', 500, 'correction', private.current_season_month(), 'Saldo iniziale'),
  ('33333333-3333-3333-3333-333333333333', 300, 'correction', (private.current_season_month() - interval '1 month')::date, 'Mese scorso');

create table public.test_fortune_payload (payload jsonb);
grant all on public.test_fortune_payload to authenticated;

-- ---------------------------------------------------------------------------
-- Probability curve and expected value
-- ---------------------------------------------------------------------------

select is(
  private.fortune_probability(0, 'plus50'),
  0.12000::numeric,
  'at balance 0, +50 has 12% probability'
);
select is(
  private.fortune_probability(500, 'plus50'),
  0.09500::numeric,
  'at balance 500, +50 has 9.5% probability'
);
select is(
  private.fortune_probability(1000, 'plus50'),
  0.07000::numeric,
  'at balance 1000, +50 has 7% probability'
);
select is(
  private.fortune_probability(5000, 'plus50'),
  0.07000::numeric,
  'd(B) never goes below zero'
);
select is(
  private.fortune_probability(-1000, 'plus50'),
  0.12000::numeric,
  'd(B) is capped at 0.05 for negative balances'
);
select is(
  private.fortune_probability(0, 'minus50'),
  0.10000::numeric,
  'at balance 0, -50 has 10% probability'
);
select is(
  private.fortune_probability(500, 'minus50'),
  0.12500::numeric,
  'at balance 500, -50 has 12.5% probability'
);
select is(
  private.fortune_probability(1000, 'minus50'),
  0.15000::numeric,
  'at balance 1000, -50 has 15% probability'
);
select is(
  private.fortune_probability(500, 'plus25'),
  0.15000::numeric,
  'constant probabilities do not change with the balance'
);
select is(
  private.fortune_probability(500, 'double'),
  0.02000::numeric,
  'x2 keeps its 2% probability'
);

create or replace function public.test_fortune_outcomes()
returns setof public.fortune_outcome
language sql
stable
as $$
  values
    ('double'::public.fortune_outcome),
    ('jackpot'), ('plus50'), ('plus25'), ('plus10'),
    ('minus10'), ('minus25'), ('minus50'), ('half'), ('bankrupt');
$$;

select is(
  (select sum(private.fortune_probability(0, outcome)) from public.test_fortune_outcomes() outcome),
  1::numeric,
  'probabilities sum to 100% at balance 0'
);
select is(
  (select sum(private.fortune_probability(500, outcome)) from public.test_fortune_outcomes() outcome),
  1::numeric,
  'probabilities sum to 100% at balance 500'
);
select is(
  (select sum(private.fortune_probability(1000, outcome)) from public.test_fortune_outcomes() outcome),
  1::numeric,
  'probabilities sum to 100% at balance 1000+'
);
select is(
  (select sum(private.fortune_probability(-200, outcome)) from public.test_fortune_outcomes() outcome),
  1::numeric,
  'probabilities sum to 100% with a negative balance'
);

select is(
  (select sum(private.fortune_probability(500, outcome) * private.fortune_delta(500, outcome))
   from public.test_fortune_outcomes() outcome),
  0::numeric,
  'expected value is zero at 500 Birre'
);
select ok(
  (select sum(private.fortune_probability(0, outcome) * private.fortune_delta(0, outcome))
   from public.test_fortune_outcomes() outcome) > 0,
  'expected value is positive below 500 Birre'
);
select ok(
  (select sum(private.fortune_probability(1000, outcome) * private.fortune_delta(1000, outcome))
   from public.test_fortune_outcomes() outcome) < 0,
  'expected value is negative above 500 Birre'
);

select is(private.fortune_delta(500, 'double'), 500::bigint, 'x2 adds the whole balance');
select is(private.fortune_delta(51, 'half'), -25::bigint, 'x0.5 rounds 51 to 26, losing 25');
select is(private.fortune_delta(50, 'half'), -25::bigint, 'x0.5 halves an even balance');
select is(private.fortune_delta(-51, 'half'), 25::bigint, 'x0.5 rounds -51 to -26');
select is(private.fortune_delta(80, 'bankrupt'), -80::bigint, 'bankruptcy empties a positive balance');
select is(private.fortune_delta(-20, 'bankrupt'), 20::bigint, 'bankruptcy returns a negative balance to zero');
select is(private.fortune_delta(0, 'bankrupt'), 0::bigint, 'bankruptcy at zero moves nothing');
select is(private.fortune_delta(0, 'jackpot'), 200::bigint, 'jackpot adds 200');
select is(private.fortune_delta(500, 'minus50'), -50::bigint, 'fixed penalties are unchanged');

-- Visual order alternates gains with losses/special slices.
select is(private.fortune_segment('double'), 0, 'x2 is the first slice');
select is(private.fortune_segment('minus10'), 1, 'a loss follows x2');
select is(private.fortune_segment('plus50'), 2, 'a gain follows the loss');
select is(private.fortune_segment('minus25'), 3, 'losses stay interleaved');
select is(private.fortune_segment('jackpot'), 4, 'jackpot keeps a gain slot');
select is(private.fortune_segment('minus50'), 5, 'the largest fixed loss is between gains');
select is(private.fortune_segment('plus25'), 6, 'gains continue alternating');
select is(private.fortune_segment('half'), 7, 'x0.5 occupies a special slot');
select is(private.fortune_segment('plus10'), 8, 'the last gain comes before bankruptcy');
select is(private.fortune_segment('bankrupt'), 9, 'bankruptcy closes the wheel');

-- ---------------------------------------------------------------------------
-- A real spin: server result, ledger row, and cooldown
-- ---------------------------------------------------------------------------

select is(private.fortune_balance('22222222-2222-2222-2222-222222222222'), 500::bigint,
  'monthly balance is summed from the current season only');

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

with first_spin as (
  insert into public.test_fortune_payload (payload)
  select public.spin_daily_wheel()
  returning payload
)
select throws_ok(
  $$select public.spin_daily_wheel()$$,
  'P0001',
  'Giro giornaliero non disponibile',
  'a second spin within 24 hours is rejected'
) from first_spin;

select is(
  (select count(*)::int from public.daily_wheel_spins where user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'the rejected second attempt created no extra spin'
);

select is(
  (select jsonb_typeof(payload) from public.test_fortune_payload limit 1),
  'object',
  'the RPC returns a single JSON object'
);
select is(
  (select payload->>'outcome' from public.test_fortune_payload limit 1)::public.fortune_outcome::text,
  (select outcome::text from public.daily_wheel_spins where user_id = '22222222-2222-2222-2222-222222222222'),
  'the reported outcome is the recorded outcome'
);
select is(
  (select (payload->>'probability')::numeric from public.test_fortune_payload limit 1),
  (select probability from public.daily_wheel_spins where user_id = '22222222-2222-2222-2222-222222222222'),
  'the reported probability is the stored spin probability'
);
select is(
  (select (payload->>'balanceAfter')::bigint - (payload->>'balanceBefore')::bigint
   from public.test_fortune_payload limit 1),
  (select (payload->>'delta')::bigint from public.test_fortune_payload limit 1),
  'balance variation matches the delta'
);

select is(
  (select count(*)::int from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222'
     and reason = 'wheel_fortune'
     and source_id = (select id from public.daily_wheel_spins
                      where user_id = '22222222-2222-2222-2222-222222222222')),
  1,
  'the spin writes exactly one keyed ledger row'
);

select is(
  (select count(*)::int from public.daily_wheel_spins
   where user_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'a member cannot read another member''s spin'
);

reset role;

select is(
  (select payload->>'probability' from public.test_fortune_payload limit 1)::numeric,
  (select private.fortune_probability(500, outcome)
   from public.daily_wheel_spins
   where user_id = '22222222-2222-2222-2222-222222222222'),
  'the probability was computed from the pre-spin balance'
);

select is(
  (select count(*)::int from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222'
     and reason = 'wheel_fortune'),
  1,
  'no duplicate payment was written'
);

-- ---------------------------------------------------------------------------
-- Eligibility and time travel
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.spin_daily_wheel()$$,
  '42501',
  null,
  'a non-member cannot spin the wheel'
);

reset role;

-- Carla's last spin is 25 hours old, so the next request is allowed.
insert into public.daily_wheel_spins (
  user_id, spun_at, outcome, probability, balance_before, balance_after,
  delta, roll, next_spin_at
)
values (
  '33333333-3333-3333-3333-333333333333', now() - interval '25 hours', 'minus10',
  0.20000, 300, 290, -10, 0.5, now() - interval '1 hour'
);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.spin_daily_wheel()$$,
  'a new spin is allowed once the 24-hour cooldown has elapsed'
);

select is(
  (select count(*)::int from public.daily_wheel_spins
   where user_id = '33333333-3333-3333-3333-333333333333'),
  2,
  'the elapsed spin and the new spin are both kept in history'
);

reset role;

-- Clients cannot write spin rows directly; the ledger remains append-only.
select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$delete from public.daily_wheel_spins$$,
  '42501',
  null,
  'a member cannot delete spin history'
);
select throws_ok(
  $$insert into public.daily_wheel_spins (
      user_id, outcome, probability, balance_before, balance_after, delta, roll, next_spin_at
    ) values (
      '22222222-2222-2222-2222-222222222222', 'jackpot', 0.02, 0, 200, 200, 0.1, now() + interval '25 hours'
    )$$,
  '42501',
  null,
  'a member cannot insert a spin'
);

reset role;

select * from finish();
rollback;
