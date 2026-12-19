-- Birre Up! A Squadre: weekly-team sourcing, join-code lobby, start gating,
-- portal/time winner, capped ledger rewards and participant-only reads (pgTAP).

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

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
   'authenticated', 'authenticated', 'member3@example.com', '', now(),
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
    json_build_object('sub', p_user_id, 'email', p_email, 'role', 'authenticated')::text,
    true
  );
$$;

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'Bruno'),
  ('33333333-3333-3333-3333-333333333333', 'Carla'),
  ('44444444-4444-4444-4444-444444444444', 'Dario');

insert into public.memberships (user_id, role, status, joined_at)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active', now() - interval '30 days'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active', now() - interval '30 days'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active', now() - interval '30 days'),
  ('44444444-4444-4444-4444-444444444444', 'member', 'active', now() - interval '30 days');

select private.ensure_season(private.current_season_month());
select private.ensure_team_week(now());

update public.team_assignments set team = 'birre'
where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
update public.team_assignments set team = 'salsicce'
where user_id in ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444');

select test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
select throws_ok(
  $$select public.birre_up_create_match(600)$$,
  '42501',
  'Member required',
  'an outsider cannot create a team match'
);

select test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
select is(
  (select (public.birre_up_create_match(600)->>'code')),
  (select code from public.birre_up_matches order by created_at desc limit 1),
  'the creator receives the room code'
);
select is(
  (select team from public.birre_up_match_players
    where user_id = '22222222-2222-2222-2222-222222222222'
      and match_id = (select id from public.birre_up_matches order by created_at desc limit 1)),
  'birre'::public.team_name,
  'the creator gets the weekly Birre team'
);

select throws_ok(
  $$select public.birre_up_start_match((select id from public.birre_up_matches order by created_at desc limit 1))$$,
  '42501',
  'Only the host can start this match',
  'a non-host cannot start the match'
);

select test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
select is(
  (select (public.birre_up_join_match((select code from public.birre_up_matches order by created_at desc limit 1))->>'status')),
  'lobby',
  'a Salsicce member joins with the code'
);
select is(
  (select team from public.birre_up_match_players
    where user_id = '33333333-3333-3333-3333-333333333333'
      and match_id = (select id from public.birre_up_matches order by created_at desc limit 1)),
  'salsicce'::public.team_name,
  'the joiner gets the weekly Salsicce team'
);
select is(
  (select (public.birre_up_set_ready((select id from public.birre_up_matches order by created_at desc limit 1), true)->>'status')),
  'lobby',
  'the joiner can mark ready'
);

select test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
select is(
  (select (public.birre_up_start_match((select id from public.birre_up_matches order by created_at desc limit 1))->>'status')),
  'active',
  'the host starts the match'
);

update public.birre_up_matches
set starts_at = now() - interval '60 seconds'
where id = (select id from public.birre_up_matches order by created_at desc limit 1);

select is(
  (select (public.birre_up_submit_match_result(
    (select id from public.birre_up_matches order by created_at desc limit 1), 360, 20, true
  )->>'status')),
  'active',
  'a portal result is accepted'
);

select test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
select is(
  (select (public.birre_up_submit_match_result(
    (select id from public.birre_up_matches order by created_at desc limit 1), 200, 10, false
  )->>'status')),
  'active',
  'the opposing team result is accepted'
);

update public.birre_up_matches
set ends_at = now() - interval '1 second'
where id = (select id from public.birre_up_matches order by created_at desc limit 1);

select is(
  (select (public.birre_up_match_state((select id from public.birre_up_matches order by created_at desc limit 1))->>'winnerTeam')),
  'birre',
  'the portal team wins'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_team_win'),
  15,
  'the winner receives 15 Birre'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason = 'birre_up_team_salsicce'),
  2,
  'the winner converts 20 salsicce at 10:1'
);
select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
    where user_id = '33333333-3333-3333-3333-333333333333'
      and reason = 'birre_up_team_loss'),
  5,
  'the loser receives 5 Birre'
);

select is(
  (select (public.birre_up_match_state((select id from public.birre_up_matches order by created_at desc limit 1))->>'winnerTeam')),
  'birre',
  'finalisation is idempotent on later reads'
);
select is(
  (select count(*)::int from public.point_transactions
    where user_id = '22222222-2222-2222-2222-222222222222'
      and reason in ('birre_up_team_win', 'birre_up_team_salsicce')),
  2,
  'no duplicate reward rows were created'
);

select test_claims('44444444-4444-4444-4444-444444444444', 'member3@example.com');
set local role authenticated;
select is(
  (select count(*)::int from public.birre_up_match_players),
  0,
  'a member outside the match cannot read its players'
);
reset role;

select finish();
rollback;
