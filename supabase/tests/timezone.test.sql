-- Group calendar boundaries use Europe/Zurich (pgTAP).
-- Run with: supabase test db
--
-- The whole file runs in one transaction and rolls back. The private helpers
-- are called before any role switch, while the session is still the owner.

begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

select is(
  (select timezone from public.group_settings),
  'Europe/Zurich',
  'the group settings declare the Zurich timezone'
);

select is(
  private.zurich_date('2026-07-15T22:30:00Z'::timestamptz),
  '2026-07-16'::date,
  'a summer instant after 22:00 UTC belongs to the next Zurich day'
);

select is(
  private.zurich_date('2026-01-15T23:30:00Z'::timestamptz),
  '2026-01-16'::date,
  'a winter instant after 23:00 UTC belongs to the next Zurich day'
);

select is(
  private.zurich_day_start('2026-07-16'::date),
  '2026-07-15T22:00:00Z'::timestamptz,
  'a summer Zurich day starts at 22:00 UTC the previous evening'
);

select is(
  private.zurich_day_start('2026-01-16'::date),
  '2026-01-15T23:00:00Z'::timestamptz,
  'a winter Zurich day starts at 23:00 UTC the previous evening'
);

select is(
  private.zurich_day_start('2026-03-30'::date)
    - private.zurich_day_start('2026-03-29'::date),
  interval '23 hours',
  'the spring daylight-saving day lasts 23 hours'
);

select is(
  private.zurich_day_start('2026-10-26'::date)
    - private.zurich_day_start('2026-10-25'::date),
  interval '25 hours',
  'the autumn daylight-saving day lasts 25 hours'
);

select is(
  private.zurich_week_start('2026-11-25T12:00:00Z'::timestamptz),
  '2026-11-23'::date,
  'a team week starts on the Zurich Monday'
);

select is(
  private.zurich_month_start('2026-11-30T23:30:00Z'::timestamptz),
  '2026-12-01'::date,
  'a season month rolls over at Zurich midnight, not UTC midnight'
);

select is(
  private.current_season_month(),
  date_trunc('month', private.current_zurich_date())::date,
  'the current season month follows the Zurich calendar'
);

select * from finish();
rollback;
