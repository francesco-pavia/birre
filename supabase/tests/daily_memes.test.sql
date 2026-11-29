-- Make it Meme daily format: pool submission, anonymous voting, payout (pgTAP).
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
  ('11111111-1111-1111-1111-111111111111', 'Creator'),
  ('22222222-2222-2222-2222-222222222222', 'Membro Uno'),
  ('33333333-3333-3333-3333-333333333333', 'Membro Due');

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active');

insert into storage.objects (bucket_id, name)
values ('meme-templates', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg');

-- ---------------------------------------------------------------------------
-- Template submission and pool wiring
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_meme_template('Template aperitivo',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg')$$,
  'a member can submit a meme template'
);

select is(
  (select count(*)::int from public.daily_pool_entries
   where kind = 'meme' and status = 'active'),
  1,
  'the template enters the meme pool'
);

reset role;

select is(
  (select count(*)::int from public.daily_pool_state where kind = 'meme'),
  1,
  'the meme kind has a draw cycle'
);

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, opens_at, closes_at, eligible_member_count
)
values (
  private.current_zurich_date(), 'meme',
  (select id from public.daily_pool_entries where kind = 'meme' limit 1),
  'Make it Meme', now() - interval '1 hour', now() + interval '1 hour', 3
);

-- ---------------------------------------------------------------------------
-- Submissions and anonymity
-- ---------------------------------------------------------------------------

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg', 'TOP', 'BOTTOM')$$,
  'a member can submit a meme'
);

select throws_ok(
  $$insert into public.daily_memes (activity_id, user_id, object_path)
    values ((select id from public.daily_activities where kind = 'meme'),
            '33333333-3333-3333-3333-333333333333',
            'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg')$$,
  '42501', null,
  'a member cannot write a meme for somebody else'
);

select is(
  public.get_daily_activity(null) #>> '{memes,0,authorName}',
  null,
  'authors are hidden while voting is open'
);

select throws_ok(
  $$select public.vote_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      (select id from public.daily_memes where user_id = '22222222-2222-2222-2222-222222222222'))$$,
  '22023', null,
  'a member cannot vote their own meme'
);

reset role;
select set_config('test.meme2_id', (
  select id from public.daily_memes where user_id = '22222222-2222-2222-2222-222222222222'
)::text, false);

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.submit_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg', 'UNO', null)$$,
  'the other member can submit a meme'
);

-- ---------------------------------------------------------------------------
-- Free captions: the server clamps untrusted values and caps the list at three.
-- ---------------------------------------------------------------------------

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');

select lives_ok(
  $$select public.submit_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg',
      p_captions => '[{"text":"LIBERO","x":150,"y":-20,"scale":9,"rotation":400,"color":"violet","outlineColor":"gold","uppercase":false,"background":true,"letterSpacing":9,"lineHeight":9}]'::jsonb)$$,
  'a member can submit styled free captions'
);

select set_config('test.meme_creator_id', (
  select id from public.daily_memes
  where user_id = '11111111-1111-1111-1111-111111111111'
)::text, false);

select is(
  (select captions #>> '{0,x}' from public.daily_memes
   where user_id = '11111111-1111-1111-1111-111111111111'),
  '100',
  'caption x is clamped to the image'
);

select is(
  (select captions #>> '{0,color}' from public.daily_memes
   where user_id = '11111111-1111-1111-1111-111111111111'),
  'white',
  'a colour outside the palette falls back to white'
);

select is(
  (select captions #>> '{0,uppercase}' from public.daily_memes
   where user_id = '11111111-1111-1111-1111-111111111111'),
  'false',
  'the uppercase choice is stored'
);

select is(
  (
    select value #>> '{captions,0,text}'
    from jsonb_array_elements(public.get_daily_activity(null) -> 'memes') value
    where value #>> '{id}' = current_setting('test.meme_creator_id')
  ),
  'LIBERO',
  'the read model exposes captions'
);

select throws_ok(
  $$select public.submit_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg',
      p_captions => '[{"text":"a"},{"text":"b"},{"text":"c"},{"text":"d"}]'::jsonb)$$,
  '22023', null,
  'a fourth caption is rejected'
);

select throws_ok(
  $$select public.submit_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg',
      p_captions => '[]'::jsonb)$$,
  '22023', null,
  'an empty caption list is rejected'
);

reset role;
select set_config('test.meme3_id', (
  select id from public.daily_memes where user_id = '33333333-3333-3333-3333-333333333333'
)::text, false);
select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select lives_ok(
  $$select public.vote_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      current_setting('test.meme2_id')::uuid)$$,
  'the other member can vote a different meme'
);

reset role;

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select lives_ok(
  $$select public.vote_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      current_setting('test.meme2_id')::uuid)$$,
  'the creator can vote a different meme'
);

reset role;

-- Changeable vote: the creator moves their vote to the other meme.
select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;
select lives_ok(
  $$select public.vote_daily_meme(
      (select id from public.daily_activities where kind = 'meme'),
      current_setting('test.meme3_id')::uuid)$$,
  'a vote can be changed before close'
);
reset role;

select is(
  (select count(*)::int from public.daily_meme_votes),
  2,
  'each voter still has exactly one vote'
);

-- ---------------------------------------------------------------------------
-- Close, payout and reveal
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select private.close_daily_activity(
      (select id from public.daily_activities where kind = 'meme'), now())$$,
  'the meme activity closes'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
   where user_id = '22222222-2222-2222-2222-222222222222'
     and reason = 'daily_meme_vote'),
  10,
  'one vote pays 10 Birre to its creator'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
   where user_id = '33333333-3333-3333-3333-333333333333'
     and reason = 'daily_meme_vote'),
  10,
  'the other creator is paid for their vote'
);

select lives_ok(
  $$select private.close_daily_activity(
      (select id from public.daily_activities where kind = 'meme'), now())$$,
  'closing again is harmless'
);

select is(
  (select coalesce(sum(amount), 0)::int from public.point_transactions
   where reason = 'daily_meme_vote'),
  20,
  're-closing does not pay twice'
);

select public.test_claims('11111111-1111-1111-1111-111111111111', 'creator@example.com');
set local role authenticated;

select is(
  (
    select value #>> '{authorName}'
    from jsonb_array_elements(public.get_daily_activity(null) -> 'memes') value
    where value #>> '{id}' = current_setting('test.meme2_id')
  ),
  'Membro Uno',
  'authors are revealed after the activity closes'
);

reset role;

select * from finish();
rollback;
