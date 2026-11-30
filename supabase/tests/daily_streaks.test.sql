-- Daily participation streaks: derived current/best, +50 every fifth day,
-- idempotent awards, format coverage, and visibility (pgTAP).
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
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000',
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

insert into public.memberships (user_id, role, status, joined_at, removed_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', now() - interval '30 days', null),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', now() - interval '30 days', null),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active', now() - interval '30 days', null);

insert into public.daily_pool_entries (kind, created_by, title, options)
values ('poll', '11111111-1111-1111-1111-111111111111', 'Sondaggio serie', array['A', 'B']);

insert into public.daily_pool_entries (kind, created_by, title, status)
values ('meme', '11111111-1111-1111-1111-111111111111', 'Meme serie', 'withdrawn');

insert into public.daily_pool_entries (
  kind, created_by, title, challenge_form, challenge_evidence,
  challenge_objective, challenge_reward, status
)
values (
  'custom', '11111111-1111-1111-1111-111111111111', 'Sfida serie',
  'task', 'proof', 'Fai una foto insieme', 25, 'withdrawn'
);

-- All fixture days lie in the recent past so member_streak() sees them.
create or replace function public.test_streak_day(p_offset integer)
returns date
language sql
stable
set search_path = ''
as $$
  select private.current_zurich_date() - 20 + p_offset;
$$;

create or replace function public.test_streak_activity(
  p_day date,
  p_kind public.daily_activity_kind,
  p_participant uuid,
  p_close boolean default true
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_entry uuid;
begin
  select entry.id into v_entry
  from public.daily_pool_entries entry
  where entry.kind = p_kind
  limit 1;

  insert into public.daily_activities (
    activity_date, kind, pool_entry_id, title, options,
    challenge_form, challenge_evidence, challenge_objective, challenge_reward,
    status, opens_at, closes_at, closed_at
  )
  values (
    p_day, p_kind, v_entry, 'Attività serie',
    case when p_kind = 'poll' then array['A', 'B'] end,
    case when p_kind = 'custom' then 'task'::public.challenge_form end,
    case when p_kind = 'custom' then 'proof'::public.challenge_evidence end,
    case when p_kind = 'custom' then 'Fai una foto insieme' end,
    case when p_kind = 'custom' then 25 end,
    case when p_close then 'closed'::public.daily_activity_status else 'open'::public.daily_activity_status end,
    private.zurich_day_start(p_day),
    private.zurich_day_start(p_day + 1),
    case when p_close then private.zurich_day_start(p_day + 1) end
  )
  returning id into v_id;

  if p_participant is not null then
    insert into public.daily_participations (activity_id, user_id, option_index, review_status)
    values (
      v_id, p_participant,
      case when p_kind = 'poll' then 0 end,
      case when p_kind = 'custom' then 'pending'::public.challenge_review_status end
    );
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Four closed days plus a fifth closed through the trusted close hook
-- ---------------------------------------------------------------------------

select public.test_streak_activity(public.test_streak_day(0), 'poll', '22222222-2222-2222-2222-222222222222');
select public.test_streak_activity(public.test_streak_day(1), 'poll', '22222222-2222-2222-2222-222222222222');
select public.test_streak_activity(public.test_streak_day(2), 'poll', '22222222-2222-2222-2222-222222222222');
select public.test_streak_activity(public.test_streak_day(3), 'poll', '22222222-2222-2222-2222-222222222222');

select is(
  (select current_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  4,
  'four consecutive participations make a streak of four'
);

select is(
  (select count(*)::integer from public.point_transactions where reason = 'streak_bonus'),
  0,
  'already-closed days never pay a retroactive bonus'
);

-- The trigger pays the bonus on the fifth participation, before the close.
select public.test_streak_activity(
  public.test_streak_day(4), 'poll', '22222222-2222-2222-2222-222222222222', false
);

select is(
  (select count(*)::integer from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  1,
  'the bonus is credited as soon as the streak reaches five'
);

select private.close_daily_activity(
  (select id from public.daily_activities where activity_date = public.test_streak_day(4))
);

select is(
  (select current_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  5,
  'the fifth consecutive day extends the streak'
);

select is(
  (select best_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  5,
  'the best streak matches the current one'
);

select is(
  (select count(*)::integer from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  1,
  'the fifth day pays exactly one streak bonus'
);

select is(
  (select amount from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  50,
  'the streak bonus is worth 50 Birre'
);

select is(
  (select season_month from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  private.zurich_month_start(private.zurich_day_start(public.test_streak_day(4))),
  'the bonus lands in the season of the activity day'
);

select private.close_daily_activity(
  (select id from public.daily_activities where activity_date = public.test_streak_day(4))
);

select is(
  (select count(*)::integer from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  1,
  'closing the same activity twice does not pay twice'
);

-- ---------------------------------------------------------------------------
-- A missed day resets the current streak but keeps the record
-- ---------------------------------------------------------------------------

select public.test_streak_activity(public.test_streak_day(5), 'poll', null);

select is(
  (select current_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  0,
  'a day with an activity but no participation breaks the streak'
);

select is(
  (select best_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  5,
  'the record survives a broken streak'
);

-- Days without an activity are absent from the table and must be skipped.
select public.test_streak_activity(public.test_streak_day(7), 'poll', '22222222-2222-2222-2222-222222222222');
select public.test_streak_activity(public.test_streak_day(8), 'poll', '22222222-2222-2222-2222-222222222222');
select public.test_streak_activity(public.test_streak_day(9), 'poll', '22222222-2222-2222-2222-222222222222');

select is(
  (select current_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  3,
  'a day with no drawn activity is skipped, not counted as a break'
);

select private.close_daily_activity(
  public.test_streak_activity(public.test_streak_day(10), 'poll', '22222222-2222-2222-2222-222222222222', false)
);
select private.close_daily_activity(
  public.test_streak_activity(public.test_streak_day(11), 'poll', '22222222-2222-2222-2222-222222222222', false)
);
select public.test_streak_activity(public.test_streak_day(12), 'poll', '22222222-2222-2222-2222-222222222222');

select is(
  (select current_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  6,
  'a new run of six consecutive days is counted'
);

select is(
  (select best_streak from private.member_streak('22222222-2222-2222-2222-222222222222')),
  6,
  'the record updates to the longer run'
);

select is(
  (select count(*)::integer from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222' and reason = 'streak_bonus'),
  2,
  'a fifth consecutive day in the new run pays a second bonus'
);

-- ---------------------------------------------------------------------------
-- Meme submission/vote and pending challenge submissions count
-- ---------------------------------------------------------------------------

select public.test_streak_activity(public.test_streak_day(13), 'poll', null);

do $$
declare v_activity_id uuid;
declare v_meme_id uuid;
begin
  select public.test_streak_activity(public.test_streak_day(14), 'meme', null, true)
  into v_activity_id;

  insert into public.daily_memes (activity_id, user_id)
  values (v_activity_id, '11111111-1111-1111-1111-111111111111')
  returning id into v_meme_id;

  insert into public.daily_meme_votes (activity_id, voter_id, meme_id)
  values (v_activity_id, '33333333-3333-3333-3333-333333333333', v_meme_id);
end;
$$;

select is(
  (select current_streak from private.member_streak('11111111-1111-1111-1111-111111111111')),
  1,
  'submitting a meme counts as participation'
);

select is(
  (select current_streak from private.member_streak('33333333-3333-3333-3333-333333333333')),
  1,
  'voting a meme counts as participation'
);

select public.test_streak_activity(public.test_streak_day(15), 'custom', '11111111-1111-1111-1111-111111111111');

select is(
  (select current_streak from private.member_streak('11111111-1111-1111-1111-111111111111')),
  2,
  'a pending challenge submission counts before approval'
);

-- ---------------------------------------------------------------------------
-- Visibility and write protection
-- ---------------------------------------------------------------------------

select public.test_claims('44444444-4444-4444-4444-444444444444', 'outsider@example.com');
set local role authenticated;

select throws_ok(
  $$select public.get_member_profile('22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'an outsider cannot inspect streak statistics'
);

select throws_ok(
  $$insert into public.point_transactions (user_id, amount, reason) values ('22222222-2222-2222-2222-222222222222', 50, 'streak_bonus')$$,
  '42501', null, 'a member cannot write a streak bonus directly'
);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');

select is(
  (select (public.get_member_profile('22222222-2222-2222-2222-222222222222') -> 'participation' -> 'streak' ->> 'current')::integer),
  0,
  'another member sees the current streak on the group profile'
);

select is(
  (select (public.get_member_profile('22222222-2222-2222-2222-222222222222') -> 'participation' -> 'streak' ->> 'best')::integer),
  6,
  'another member sees the best streak on the group profile'
);

reset role;

select * from finish();
rollback;
