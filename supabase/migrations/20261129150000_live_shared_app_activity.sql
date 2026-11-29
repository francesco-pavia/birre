-- Extend the shared live signal to the remaining shared parts of the app:
-- events, RSVPs and check-ins, profiles, seasons and badges, membership and
-- invitations, group settings and recap views. Private push/notification
-- plumbing and read markers stay out: they change too often and carry no
-- shared content.

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'events',
    'event_responses',
    'event_checkins',
    'event_checkin_codes',
    'profiles',
    'seasons',
    'season_badges',
    'memberships',
    'invitations',
    'invitation_redemptions',
    'group_settings',
    'recap_views'
  ]
  loop
    if not exists (
      select 1
      from pg_trigger
      where tgname = 'group_activity_' || table_name
        and tgrelid = ('public.' || table_name)::regclass
    ) then
      execute format(
        'create trigger group_activity_%1$I after insert or update or delete on public.%1$I for each statement execute function private.touch_group_activity()',
        table_name
      );
    end if;
  end loop;
end;
$$;
