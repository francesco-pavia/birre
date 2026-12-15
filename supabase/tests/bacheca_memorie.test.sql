-- Bacheca delle Memorie: permanent photo board, RLS, server-owned inserts,
-- automatic carry-over from closed Foto del giorno activities, and the
-- exclusion of board images from the 30-day game-image sweep (pgTAP).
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
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'creator@example.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), null, null, null, null, null, null),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member@example.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), null, null, null, null, null, null),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member2@example.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), null, null, null, null, null, null),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@example.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), null, null, null, null, null, null),
  ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'outsider@example.com', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), null, null, null, null, null, null);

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

insert into public.memberships (user_id, role, status)
values
  ('11111111-1111-1111-1111-111111111111', 'creator', 'active'),
  ('22222222-2222-2222-2222-222222222222', 'member', 'active'),
  ('33333333-3333-3333-3333-333333333333', 'member', 'active'),
  ('44444444-4444-4444-4444-444444444444', 'admin', 'active');

-- The server uploads into this private bucket; the database only registers
-- objects that already exist there.
insert into storage.objects (bucket_id, name)
values
  ('daily-photos', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'),
  ('daily-photos', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg'),
  ('daily-photos', 'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg'),
  ('daily-photos', 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg'),
  ('daily-photos', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg'),
  ('daily-photos', 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  ('daily-photos', '12345678-1234-1234-1234-1234567890ab.jpg');

insert into public.daily_pool_entries (kind, created_by, title, photo_path, answer_month, answer_year)
values
  ('photo', '11111111-1111-1111-1111-111111111111', 'Gita al lago', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 7, 2024),
  ('photo', '11111111-1111-1111-1111-111111111111', 'Foto vecchia', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg', 6, 2018),
  ('photo', '11111111-1111-1111-1111-111111111111', 'Foto sulla neve', 'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg', 2, 2023);

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, photo_path, answer_month,
  answer_year, opens_at, closes_at, eligible_member_count, status
)
values (
  '2026-12-07', 'photo',
  (select id from public.daily_pool_entries where title = 'Gita al lago'),
  'Gita al lago', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 7, 2024,
  now(), now() + interval '1 day', 4, 'open'
);

-- ---------------------------------------------------------------------------
-- Outsiders and direct writes
-- ---------------------------------------------------------------------------

select public.test_claims('55555555-5555-5555-5555-555555555555', 'outsider@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.memory_board_photos),
  0,
  'an outsider sees no board photos'
);

select throws_ok(
  $$select public.add_memory_board_photo('dddddddd-dddd-dddd-dddd-dddddddddddd.jpg', 'Foto', 7, 2024)$$,
  '42501',
  null,
  'an outsider cannot register a photo'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select throws_ok(
  $$insert into public.memory_board_photos (object_path, source, taken_month, taken_year)
    values ('dddddddd-dddd-dddd-dddd-dddddddddddd.jpg', 'upload', 7, 2024)$$,
  '42501',
  null,
  'a member cannot insert a board row directly'
);

select throws_ok(
  $$select public.add_memory_board_photo('non valido', 'Foto', 7, 2024)$$,
  '22023',
  null,
  'a malformed object path is rejected'
);

select throws_ok(
  $$select public.add_memory_board_photo('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg', 'Foto', 13, 2024)$$,
  '22023',
  null,
  'an invalid month is rejected'
);

select throws_ok(
  $$select public.add_memory_board_photo('zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz.jpg', 'Foto', 7, 2024)$$,
  '22023',
  null,
  'a path with no stored object is rejected'
);

-- ---------------------------------------------------------------------------
-- Dedicated uploads and deletion rights
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.add_memory_board_photo('dddddddd-dddd-dddd-dddd-dddddddddddd.jpg', 'Serate in terrazza', 8, 2025)$$,
  'a member can register an uploaded photo'
);

select lives_ok(
  $$select public.add_memory_board_photo('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg', '', 9, 2025)$$,
  'the caption is optional'
);

select is(
  (select count(*)::int from public.memory_board_photos where source = 'upload'),
  2,
  'both uploads are registered'
);

reset role;

select public.test_claims('33333333-3333-3333-3333-333333333333', 'member2@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.memory_board_photos),
  2,
  'another active member sees the whole board'
);

select is(
  (select count(*)::int from public.memory_board_photos
    where object_path = 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg'),
  1,
  'the photo exists before the deletion attempt'
);

delete from public.memory_board_photos
where object_path = 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg';

select is(
  (select count(*)::int from public.memory_board_photos
    where object_path = 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg'),
  1,
  'a member cannot delete somebody else''s photo'
);

reset role;

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

delete from public.memory_board_photos
where object_path = 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg';

select is(
  (select count(*)::int from public.memory_board_photos
    where object_path = 'dddddddd-dddd-dddd-dddd-dddddddddddd.jpg'),
  0,
  'the uploader can delete their own photo'
);

reset role;

select public.test_claims('44444444-4444-4444-4444-444444444444', 'admin@example.com');
set local role authenticated;

delete from public.memory_board_photos
where object_path = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.jpg';

select is(
  (select count(*)::int from public.memory_board_photos where source = 'upload'),
  0,
  'an administrator can delete another member''s photo'
);

reset role;

-- ---------------------------------------------------------------------------
-- Automatic carry-over when Foto del giorno closes
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int from public.memory_board_photos where source = 'daily_photo'),
  0,
  'an open photo activity is not on the board'
);

update public.daily_activities
set status = 'closed', closed_at = now()
where activity_date = '2026-12-07';

select is(
  (select count(*)::int from public.memory_board_photos where source = 'daily_photo'),
  1,
  'the closed photo enters the board automatically'
);

select is(
  (select caption from public.memory_board_photos where source = 'daily_photo'),
  'Gita al lago',
  'the activity title becomes the board caption'
);

select is(
  (select taken_month::int from public.memory_board_photos where source = 'daily_photo'),
  7,
  'the revealed month becomes the board date'
);

update public.daily_activities
set closed_at = closed_at + interval '1 minute'
where activity_date = '2026-12-07';

select is(
  (select count(*)::int from public.memory_board_photos where source = 'daily_photo'),
  1,
  'closing again does not duplicate the board entry'
);

-- The same pool entry can be drawn again on another day. It is still a valid
-- game day but must not create a second copy of the same memory.
insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, photo_path, answer_month,
  answer_year, opens_at, closes_at, eligible_member_count, status
)
values (
  '2026-12-08', 'photo',
  (select id from public.daily_pool_entries where title = 'Gita al lago'),
  'Gita al lago', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg', 7, 2024,
  now(), now() + interval '1 day', 4, 'open'
);

update public.daily_activities
set status = 'closed', closed_at = now()
where activity_date = '2026-12-08';

select is(
  (select count(*)::int from public.memory_board_photos where source = 'daily_photo'),
  1,
  'a repeated draw of the same image does not add another board row'
);

-- ---------------------------------------------------------------------------
-- Board images are exempt from the 30-day sweep
-- ---------------------------------------------------------------------------

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, photo_path, answer_month,
  answer_year, opens_at, closes_at, eligible_member_count, status, closed_at
)
values (
  '2026-01-05', 'photo',
  (select id from public.daily_pool_entries where title = 'Foto vecchia'),
  'Foto vecchia', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg', 6, 2018,
  '2026-01-05T00:00:00+01:00', '2026-01-06T00:00:00+01:00', 4, 'closed',
  now() - interval '31 days'
);

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, photo_path, answer_month,
  answer_year, opens_at, closes_at, eligible_member_count, status
)
values (
  '2026-01-06', 'photo',
  (select id from public.daily_pool_entries where title = 'Foto sulla neve'),
  'Foto sulla neve', 'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg', 2, 2023,
  '2026-01-06T00:00:00+01:00', '2026-01-07T00:00:00+01:00', 4, 'open'
);

update public.daily_activities
set status = 'closed', closed_at = now() - interval '31 days'
where activity_date = '2026-01-06';

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (select count(*)::int from public.list_expired_daily_photos()),
  1,
  'only the non-board image past retention is listed'
);

select lives_ok(
  $$select public.mark_daily_photos_deleted(array['cccccccc-cccc-cccc-cccc-cccccccccccc.jpg'])$$,
  'marking a board image is accepted without deleting it'
);

select ok(
  (select photo_path = 'cccccccc-cccc-cccc-cccc-cccccccccccc.jpg'
    from public.daily_activities where activity_date = '2026-01-06'),
  'a board image path is never cleared'
);

reset role;

-- Pool entries are owner-scoped, so this check runs as the function owner.
select ok(
  (select status = 'active' from public.daily_pool_entries where title = 'Foto sulla neve'),
  'a pool entry for a board image stays active'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select lives_ok(
  $$select public.mark_daily_photos_deleted(array['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg'])$$,
  'an ordinary expired image can be marked deleted'
);

select ok(
  (select photo_path is null from public.daily_activities where activity_date = '2026-01-05'),
  'the ordinary expired image path is cleared'
);

select is(
  (select count(*)::int from public.memory_board_photos),
  2,
  'the board still holds exactly the two carried-over photos'
);

-- ---------------------------------------------------------------------------
-- Optional exact day: private until close, precise on the board
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.submit_photo('ffffffff-ffff-ffff-ffff-ffffffffffff.jpg', 2, 2024, 30)$$,
  '22023',
  null,
  'a day that does not exist in the month is rejected'
);

select lives_ok(
  $$select public.submit_photo(
      'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg', 2, 2024, 29, 'Gita al lago')$$,
  'a real calendar day and an optional title are accepted'
);

select is(
  (select answer_day::int from public.daily_pool_entries
    where photo_path = 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  29,
  'the day is stored privately with the photo prompt'
);

reset role;

insert into public.daily_activities (
  activity_date, kind, pool_entry_id, title, photo_path,
  answer_month, answer_year, answer_day,
  opens_at, closes_at, eligible_member_count, status
)
values (
  '2026-12-09', 'photo',
  (select id from public.daily_pool_entries
    where photo_path = 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  (select title from public.daily_pool_entries
     where photo_path = 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg',
  2, 2024, 29,
  now(), now() + interval '1 day', 4, 'open'
);

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select ok(
  (public.get_daily_activity('2026-12-09'::date) ->> 'answerDay') is null,
  'the exact day stays hidden while the activity is open'
);

reset role;

update public.daily_activities
set status = 'closed', closed_at = now()
where activity_date = '2026-12-09';

select public.test_claims('22222222-2222-2222-2222-222222222222', 'member@example.com');
set local role authenticated;

select is(
  (public.get_daily_activity('2026-12-09'::date) ->> 'answerDay'),
  '29',
  'the exact day is revealed after close'
);

select is(
  (select taken_date::text from public.memory_board_photos
    where object_path = 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  '2024-02-29',
  'the board stores the exact date for a carried-over photo'
);

select is(
  (select caption from public.memory_board_photos
    where object_path = 'ffffffff-ffff-ffff-ffff-ffffffffffff.jpg'),
  'Gita al lago',
  'a custom photo title becomes the Bacheca caption'
);

select throws_ok(
  $$select public.add_memory_board_photo('12345678-1234-1234-1234-1234567890ab.jpg', 'Foto con giorno', 6, 2026, 31)$$,
  '22023',
  null,
  'an invalid day is rejected on manual uploads too'
);

select lives_ok(
  $$select public.add_memory_board_photo('12345678-1234-1234-1234-1234567890ab.jpg', 'Foto con giorno', 6, 2026, 12)$$,
  'a manual upload can include a day'
);

select is(
  (select taken_date::text from public.memory_board_photos
    where object_path = '12345678-1234-1234-1234-1234567890ab.jpg'),
  '2026-06-12',
  'the manual upload stores the exact date'
);

select * from finish();
rollback;
