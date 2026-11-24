-- Birre Calde — opt-in Web Push notifications.
--
-- Preferences and browser subscriptions are private to their owner. Trusted
-- database triggers and the scheduled sweep fill a queue; the /api/push/flush
-- route handler claims it and sends the encrypted Web Push payloads. No client
-- can write the queue or read another member's preferences or subscription.

create type public.notification_category as enum ('games', 'events', 'season', 'week');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  games boolean not null default false,
  events boolean not null default false,
  season boolean not null default false,
  week boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.push_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  endpoint text not null check (char_length(endpoint) between 1 and 2000),
  p256dh text not null check (char_length(p256dh) between 1 and 512),
  auth text not null check (char_length(auth) between 1 and 256),
  created_at timestamptz not null default now()
);

create table public.notification_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category public.notification_category not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 300),
  url text not null check (url like '/%' and url not like '//%'),
  source_key text not null check (char_length(source_key) between 1 and 200),
  attempts integer not null default 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  constraint notification_queue_once unique (user_id, source_key)
);

create index notification_queue_pending_idx
  on public.notification_queue (created_at)
  where sent_at is null;

-- One row holds the app origin and the shared secret used by pg_cron to call
-- the sender. It is never exposed to authenticated clients.
create table public.push_delivery_config (
  id boolean primary key default true check (id),
  origin text not null check (
    origin like 'https://%' or origin like 'http://localhost:%' or origin like 'http://127.0.0.1:%'
  ),
  secret text not null check (char_length(secret) between 16 and 200),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security and grants
-- ---------------------------------------------------------------------------

alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_queue enable row level security;
alter table public.push_delivery_config enable row level security;

revoke all on table public.notification_preferences from anon, authenticated;
grant select, insert, update on table public.notification_preferences to authenticated;

create policy notification_preferences_owner on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_member()))
  with check (user_id = (select auth.uid()) and (select private.is_active_member()));

revoke all on table public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

create policy push_subscriptions_owner on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active_member()))
  with check (user_id = (select auth.uid()) and (select private.is_active_member()));

-- The queue and delivery config are reachable only through security-definer
-- functions and the service-role sender.

-- ---------------------------------------------------------------------------
-- Enqueue helpers
-- ---------------------------------------------------------------------------

create or replace function private.notification_month_label(p_month date)
returns text
language sql
set search_path = ''
as $$
  select case extract(month from p_month)::int
    when 1 then 'gennaio' when 2 then 'febbraio' when 3 then 'marzo'
    when 4 then 'aprile' when 5 then 'maggio' when 6 then 'giugno'
    when 7 then 'luglio' when 8 then 'agosto' when 9 then 'settembre'
    when 10 then 'ottobre' when 11 then 'novembre' else 'dicembre'
  end || ' ' || extract(year from p_month)::text;
$$;

-- Shared insert: only active members who opted into the category are queued,
-- and a source key makes every event idempotent.
create or replace function private.notify_users(
  p_user_ids uuid[],
  p_category public.notification_category,
  p_title text,
  p_body text,
  p_url text,
  p_source_key text,
  p_exclude_user uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notification_queue (user_id, category, title, body, url, source_key)
  select m.user_id, p_category, p_title, p_body, p_url, p_source_key
  from public.memberships m
  join public.notification_preferences pref on pref.user_id = m.user_id
  where m.status = 'active'
    and m.user_id = any(p_user_ids)
    and (p_exclude_user is null or m.user_id <> p_exclude_user)
    and case p_category
          when 'games' then pref.games
          when 'events' then pref.events
          when 'season' then pref.season
          when 'week' then pref.week
        end
  on conflict (user_id, source_key) do nothing;
end;
$$;

create or replace function private.notify_active_members(
  p_category public.notification_category,
  p_title text,
  p_body text,
  p_url text,
  p_source_key text,
  p_exclude_user uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_users(
    array(select user_id from public.memberships where status = 'active'),
    p_category, p_title, p_body, p_url, p_source_key, p_exclude_user
  );
end;
$$;

-- Supabase grants EXECUTE on new functions to authenticated by default, so
-- revoking only from PUBLIC is not enough for the queue and fan-out helpers.
revoke all on function private.notification_month_label(date) from public, anon, authenticated;
revoke all on function private.notify_users(uuid[], public.notification_category, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function private.notify_active_members(public.notification_category, text, text, text, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Event triggers
-- ---------------------------------------------------------------------------

create or replace function private.notify_event_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_active_members(
    'events',
    'Nuovo evento',
    left(new.title, 200),
    '/events/' || new.id::text,
    'event:' || new.id::text || ':created',
    new.organizer_id
  );
  return new;
end;
$$;

create or replace function private.notify_event_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attendees uuid[];
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    select array_agg(r.user_id) into v_attendees
    from public.event_responses r
    where r.event_id = new.id and r.status <> 'cant_go';

    if v_attendees is not null then
      perform private.notify_users(
        v_attendees, 'events', 'Evento annullato', left(new.title, 200),
        '/events', 'event:' || new.id::text || ':cancelled'
      );
    end if;
    return new;
  end if;

  if new.title is distinct from old.title
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.location is distinct from old.location then
    select array_agg(r.user_id) into v_attendees
    from public.event_responses r
    where r.event_id = new.id and r.status <> 'cant_go';

    if v_attendees is not null then
      perform private.notify_users(
        v_attendees, 'events', 'Evento modificato', left(new.title, 200),
        '/events/' || new.id::text,
        'event:' || new.id::text || ':changed:' || extract(epoch from new.updated_at)::text,
        (select auth.uid())
      );
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.notify_rsvp_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organizer uuid;
  v_title text;
  v_who text;
  v_label text;
begin
  select e.organizer_id, e.title
    into v_organizer, v_title
  from public.events e
  where e.id = new.event_id and e.cancelled_at is null;

  if v_organizer is null or v_organizer = new.user_id then
    return new;
  end if;

  select display_name into v_who from public.profiles where id = new.user_id;
  v_label := case new.status
    when 'going' then 'ci sarà'
    when 'maybe' then 'forse'
    when 'cant_go' then 'non ci sarà'
    else 'ha risposto'
  end;

  perform private.notify_users(
    array[v_organizer],
    'events',
    'Risposta a un evento',
    left(coalesce(v_who, 'Un membro'), 60) || ' ' || v_label || ': ' || left(v_title, 80),
    '/events/' || new.event_id::text,
    'rsvp:' || new.event_id::text || ':' || new.user_id::text || ':' || extract(epoch from new.updated_at)::text
  );

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Game, season and team-week triggers
-- ---------------------------------------------------------------------------

create or replace function private.notify_game_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  select title into v_title from public.special_games where id = new.game_id;
  perform private.notify_users(
    array[new.user_id], 'games', 'Invito a una partita',
    left(coalesce(v_title, 'Una partita'), 200), '/play',
    'game-invite:' || new.game_id::text || ':' || new.user_id::text
  );
  return new;
end;
$$;

create or replace function private.notify_game_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_participants uuid[];
  v_heading text;
  v_key text;
begin
  if old.status is distinct from new.status then
    if new.status = 'active' and old.status <> 'active' then
      v_heading := 'Partita iniziata';
      v_key := 'game-start:' || new.id::text;
    elsif new.status in ('finished', 'cancelled', 'voided')
          and old.status not in ('finished', 'cancelled', 'voided') then
      v_heading := case new.status
        when 'finished' then 'Risultato partita'
        else 'Partita annullata'
      end;
      v_key := 'game-end:' || new.id::text;
    else
      return new;
    end if;

    select array_agg(p.user_id) into v_participants
    from public.game_participants p
    where p.game_id = new.id;

    if v_participants is not null then
      perform private.notify_users(
        v_participants, 'games', v_heading,
        left(coalesce(new.title, 'Una partita'), 200), '/play', v_key
      );
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.notify_team_week()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_active_members(
    'week', 'Nuova settimana di squadra',
    'Birre e Salsicce hanno nuove squadre.', '/ranking',
    'week:' || new.starts_at::text
  );
  return new;
end;
$$;

create or replace function private.notify_season()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_active_members(
    'season', 'Nuova stagione',
    'È iniziata la stagione di ' || private.notification_month_label(new.month_start),
    '/ranking', 'season:' || new.month_start::text
  );
  return new;
end;
$$;

create or replace function private.notify_due_daily_activity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_active_members(
    'games', 'Oggi si gioca',
    'Apri Gioca per scoprire l''attività di oggi.', '/play',
    'daily:' || private.current_zurich_date()::text
  );
end;
$$;

revoke all on function private.notify_event_created() from public, anon, authenticated;
revoke all on function private.notify_event_updated() from public, anon, authenticated;
revoke all on function private.notify_rsvp_changed() from public, anon, authenticated;
revoke all on function private.notify_game_invite() from public, anon, authenticated;
revoke all on function private.notify_game_status() from public, anon, authenticated;
revoke all on function private.notify_team_week() from public, anon, authenticated;
revoke all on function private.notify_season() from public, anon, authenticated;
revoke all on function private.notify_due_daily_activity() from public, anon, authenticated;

create trigger events_notify_created
  after insert on public.events
  for each row execute function private.notify_event_created();

create trigger events_notify_updated
  after update on public.events
  for each row execute function private.notify_event_updated();

create trigger event_responses_notify_changed
  after insert or update on public.event_responses
  for each row execute function private.notify_rsvp_changed();

create trigger game_invitations_notify_created
  after insert on public.game_invitations
  for each row execute function private.notify_game_invite();

create trigger special_games_notify_status
  after update on public.special_games
  for each row execute function private.notify_game_status();

create trigger team_weeks_notify_created
  after insert on public.team_weeks
  for each row execute function private.notify_team_week();

create trigger seasons_notify_created
  after insert on public.seasons
  for each row execute function private.notify_season();

-- ---------------------------------------------------------------------------
-- Sender queue API (service role only)
-- ---------------------------------------------------------------------------

create or replace function public.claim_push_notifications(p_limit integer default 50)
returns table (id bigint, endpoint text, p256dh text, auth text, title text, body text, url text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with picked as (
    select n.id
    from public.notification_queue n
    join public.push_subscriptions s on s.user_id = n.user_id
    join public.notification_preferences pref on pref.user_id = n.user_id
    join public.memberships m on m.user_id = n.user_id and m.status = 'active'
    where n.sent_at is null
      and n.attempts < 5
      and (n.claimed_at is null or n.claimed_at < now() - interval '2 minutes')
      and case n.category
            when 'games' then pref.games
            when 'events' then pref.events
            when 'season' then pref.season
            when 'week' then pref.week
          end
    order by n.created_at
    limit least(greatest(p_limit, 1), 100)
    for update of n skip locked
  ), claimed as (
    update public.notification_queue q
    set attempts = q.attempts + 1, claimed_at = now()
    from picked p
    where q.id = p.id
    returning q.id, q.title, q.body, q.url, q.user_id
  )
  select c.id, s.endpoint, s.p256dh, s.auth, c.title, c.body, c.url
  from claimed c
  join public.push_subscriptions s on s.user_id = c.user_id;
end;
$$;

create or replace function public.finish_push_notification(
  p_id bigint,
  p_delivered boolean,
  p_invalid_subscription boolean default false,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.notification_queue where id = p_id;
  if v_user is null then
    return;
  end if;

  if p_delivered then
    update public.notification_queue
    set sent_at = now(), last_error = null
    where id = p_id;
  elsif p_invalid_subscription then
    delete from public.push_subscriptions where user_id = v_user;
    update public.notification_queue
    set sent_at = now(), last_error = left(coalesce(p_error, 'subscription gone'), 300)
    where id = p_id;
  else
    update public.notification_queue
    set last_error = left(coalesce(p_error, 'delivery failed'), 300),
        claimed_at = null,
        sent_at = case when attempts >= 5 then now() else sent_at end
    where id = p_id;
  end if;
end;
$$;

revoke all on function public.claim_push_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_push_notifications(integer) to service_role;
revoke all on function public.finish_push_notification(bigint, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.finish_push_notification(bigint, boolean, boolean, text) to service_role;

-- ---------------------------------------------------------------------------
-- Scheduled work: ensure time-based rows exist and post a "new day" note.
-- ---------------------------------------------------------------------------

create or replace function public.run_due_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_month date;
begin
  -- Time-based rows are created here so their notifications are not delayed
  -- until a member happens to open the app. Both helpers are idempotent.
  perform private.ensure_season(private.current_season_month());
  perform private.ensure_team_week(now());
  perform private.notify_due_daily_activity();

  -- Game invitations older than 24 hours and bets without an outcome.
  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  -- Daily activities whose window has ended. The next activity is still drawn
  -- lazily on page load, because drawing needs a member session.
  perform private.close_due_daily_activities();

  -- Team weeks ending at Monday 00:00 Zurich.
  for v_week_id in
    select week.id
    from public.team_weeks week
    where week.status = 'open'
      and week.ends_at <= now()
    order by week.starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;

  -- Seasons ending at the last day of the month.
  for v_month in
    select season.month_start
    from public.seasons season
    where season.status = 'active'
      and season.month_end < private.current_zurich_date()
    order by season.month_start
  loop
    perform private.close_season(v_month, now());
  end loop;
end;
$$;

create extension if not exists pg_net with schema extensions;
grant usage on schema extensions to postgres;

-- cron.schedule upserts by job name, so re-applying this is safe. The sender
-- is only called when a member has configured a delivery destination.
select cron.schedule(
  'birre-push-flush',
  '* * * * *',
  $$
  select extensions.http_post(
    url := c.origin || '/api/push/flush',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', c.secret
    ),
    body := '{}'
  )
  from public.push_delivery_config c
  where c.id and c.enabled
  $$
);
