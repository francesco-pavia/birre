-- Birrevision — room-based Italian music quiz.
--
-- The game follows the Birropoly architecture: one private group, Supabase
-- Auth/Postgres/RLS/Realtime, SECURITY DEFINER RPCs under a per-game advisory
-- lock, thin server actions, and the existing append-only Birre ledger. Song
-- answers, idempotency records and rewards have no client SELECT grant: every
-- read goes through birrevision_get_state(), which reveals answers only for
-- rounds whose server-side deadline has passed.

create type public.birrevision_phase as enum (
  'lobby', 'playing', 'paused', 'finished', 'cancelled', 'voided'
);
create type public.birrevision_round_status as enum (
  'upcoming', 'scheduled', 'playing', 'revealed', 'voided'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.birrevision_games (
  game_id uuid primary key references public.special_games (id) on delete cascade,
  phase public.birrevision_phase not null default 'lobby',
  host_id uuid not null references auth.users (id) on delete cascade,
  room_code text not null unique,
  title text not null,
  categories text[] not null,
  rounds_total integer not null default 10 check (rounds_total between 1 and 20),
  min_players integer not null default 1 check (min_players between 1 and 8),
  heartbeat_timeout_seconds integer not null default 30
    check (heartbeat_timeout_seconds between 10 and 120),
  answer_seconds integer not null default 30 check (answer_seconds between 10 and 120),
  lead_seconds integer not null default 8 check (lead_seconds between 3 and 30),
  conversion_rate integer not null default 100 check (conversion_rate between 10 and 1000),
  rules jsonb not null default '{
    "titleBoth": 100, "titleOnly": 50, "wrong": 0,
    "speedBonusMax": 50, "speedWindowSeconds": 20
  }'::jsonb,
  current_round_id uuid,
  event_version bigint not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  paused_at timestamptz,
  voided_round_id uuid,
  winner_ids uuid[],
  result jsonb,
  created_at timestamptz not null default now()
);

create index birrevision_games_phase_idx on public.birrevision_games (phase, created_at desc);

create table public.birrevision_players (
  game_id uuid not null references public.birrevision_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  ready boolean not null default false,
  salsicce integer not null default 0 check (salsicce >= 0),
  answered_count integer not null default 0 check (answered_count >= 0),
  response_ms_total bigint not null default 0 check (response_ms_total >= 0),
  last_seen_at timestamptz,
  primary key (game_id, user_id)
);

create table public.birrevision_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  position integer not null,
  active boolean not null default true
);

create table public.birrevision_songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  category_id uuid not null references public.birrevision_categories (id) on delete restrict,
  title_aliases text[] not null default '{}'::text[],
  artist_aliases text[] not null default '{}'::text[],
  clip_path text not null,
  clip_offset_seconds numeric(8, 3) not null default 0 check (clip_offset_seconds >= 0),
  clip_duration_seconds numeric(8, 3) not null check (clip_duration_seconds > 0),
  artwork_path text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.birrevision_rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birrevision_games (game_id) on delete cascade,
  round_no integer not null check (round_no > 0),
  song_id uuid not null references public.birrevision_songs (id) on delete restrict,
  status public.birrevision_round_status not null default 'upcoming',
  start_at timestamptz,
  reveal_at timestamptz,
  clip_offset_seconds numeric(8, 3),
  clip_duration_seconds numeric(8, 3),
  created_at timestamptz not null default now(),
  unique (game_id, round_no)
);

create index birrevision_rounds_game_idx on public.birrevision_rounds (game_id, round_no);

create table public.birrevision_answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birrevision_games (game_id) on delete cascade,
  round_id uuid not null references public.birrevision_rounds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title_input text not null,
  artist_input text not null,
  title_normalized text not null,
  artist_normalized text not null,
  response_ms integer not null check (response_ms >= 0),
  title_correct boolean,
  artist_correct boolean,
  salsicce_awarded integer not null default 0 check (salsicce_awarded >= 0),
  submitted_at timestamptz not null default now(),
  unique (round_id, user_id)
);

create index birrevision_answers_round_idx on public.birrevision_answers (round_id);

-- Append-only transition ledger. A round can be started or revealed once;
-- repeated client/deadline/cron calls are harmless and return current state.
create table public.birrevision_round_events (
  round_id uuid not null references public.birrevision_rounds (id) on delete cascade,
  kind text not null check (kind in ('start', 'reveal', 'void')),
  actor uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (round_id, kind)
);

-- Published to Realtime as a signal only; no secrets in the payload.
create table public.birrevision_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.birrevision_games (game_id) on delete cascade,
  kind text not null,
  round_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index birrevision_events_game_idx on public.birrevision_events (game_id, created_at desc);

-- Private: the ledger source_id makes settlement unique and auditable.
create table public.birrevision_rewards (
  game_id uuid not null references public.birrevision_games (game_id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  eligible_salsicce integer not null,
  conversion_rate integer not null,
  birre_awarded integer not null,
  salsicce_remainder integer not null,
  source_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id),
  constraint birrevision_rewards_values check (
    eligible_salsicce >= 0 and conversion_rate > 0
    and birre_awarded >= 0 and salsicce_remainder >= 0
    and birre_awarded * conversion_rate <= eligible_salsicce
  )
);

-- ---------------------------------------------------------------------------
-- Seed data: categories and a small original, public-domain dev catalogue.
-- Replace these rows with licensed songs when a provider is configured.
-- ---------------------------------------------------------------------------

insert into public.birrevision_categories (slug, label, position) values
  ('sanremo', 'Sanremo', 10),
  ('classici', 'Classici italiani', 20),
  ('anni_80', 'Hit degli anni 80', 30),
  ('anni_90', 'Hit degli anni 90', 40),
  ('anni_2000', 'Hit degli anni 2000', 50),
  ('pop', 'Pop italiano', 60),
  ('rock', 'Rock italiano', 70),
  ('rap', 'Rap e hip-hop italiano', 80),
  ('estati', 'Hit dell’estate', 90),
  ('eurovision', 'Eurovision e Sanremo in Europa', 100)
on conflict (slug) do nothing;

insert into public.birrevision_songs
  (title, artist, category_id, clip_path, clip_offset_seconds, clip_duration_seconds)
select data.title, data.artist, category.id, data.clip_path, 0, 10
from (values
  ('La canzone del sole', 'I Quattro Gatti', 'sanremo', '/birrevision/audio/brv-01.wav'),
  ('Un bacio di limone', 'Betta e i Birrai', 'classici', '/birrevision/audio/brv-02.wav'),
  ('Neon sul lungomare', 'I Ragazzi del 84', 'anni_80', '/birrevision/audio/brv-03.wav'),
  ('Ultimo treno per Milano', 'Le Luci di Notte', 'anni_80', '/birrevision/audio/brv-04.wav'),
  ('Cuori in cassetta', 'Gli Amici del Bar', 'anni_90', '/birrevision/audio/brv-05.wav'),
  ('Domani chissà', 'Marco e la Banda', 'anni_90', '/birrevision/audio/brv-06.wav'),
  ('Latitude estate', 'Radio Sole', 'anni_2000', '/birrevision/audio/brv-07.wav'),
  ('Il primo giorno di settembre', 'I Nuovi Italiani', 'pop', '/birrevision/audio/brv-08.wav'),
  ('Ruggine e politene', 'I Tetti di Zürigo', 'rock', '/birrevision/audio/brv-09.wav'),
  ('Rima col cuore', 'DJ Salsiccia', 'rap', '/birrevision/audio/brv-10.wav'),
  ('Sole a mezzanotte', 'La Banda del Bosco', 'estati', '/birrevision/audio/brv-11.wav'),
  ('Una nota per l’Europa', 'I Colori del Nord', 'eurovision', '/birrevision/audio/brv-12.wav')
) as data(title, artist, slug, clip_path)
join public.birrevision_categories category on category.slug = data.slug
where not exists (
  select 1 from public.birrevision_songs song where song.clip_path = data.clip_path
);

-- ---------------------------------------------------------------------------
-- RLS, grants and Realtime publication
-- ---------------------------------------------------------------------------

alter table public.birrevision_games enable row level security;
alter table public.birrevision_players enable row level security;
alter table public.birrevision_categories enable row level security;
alter table public.birrevision_songs enable row level security;
alter table public.birrevision_rounds enable row level security;
alter table public.birrevision_answers enable row level security;
alter table public.birrevision_round_events enable row level security;
alter table public.birrevision_events enable row level security;
alter table public.birrevision_rewards enable row level security;

revoke all on table public.birrevision_games from anon, authenticated;
revoke all on table public.birrevision_players from anon, authenticated;
revoke all on table public.birrevision_categories from anon, authenticated;
revoke all on table public.birrevision_songs from anon, authenticated;
revoke all on table public.birrevision_rounds from anon, authenticated;
revoke all on table public.birrevision_answers from anon, authenticated;
revoke all on table public.birrevision_round_events from anon, authenticated;
revoke all on table public.birrevision_events from anon, authenticated;
revoke all on table public.birrevision_rewards from anon, authenticated;

grant select on table public.birrevision_games to authenticated;
grant select on table public.birrevision_players to authenticated;
grant select on table public.birrevision_categories to authenticated;
grant select on table public.birrevision_rounds to authenticated;
grant select on table public.birrevision_events to authenticated;

-- Songs carry the hidden answers; answers carry guesses; round_events carry
-- idempotency keys; rewards are private ledger links. None is client-readable.

create or replace function private.birrevision_is_player(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (select private.is_active_member())
    and exists (
      select 1 from public.birrevision_players player
      where player.game_id = p_game_id and player.user_id = (select auth.uid())
    );
$$;

revoke all on function private.birrevision_is_player(uuid) from public;
grant execute on function private.birrevision_is_player(uuid) to authenticated, service_role;

create policy birrevision_games_select_player on public.birrevision_games
  for select to authenticated
  using ((select private.birrevision_is_player(game_id)));

create policy birrevision_players_select_player on public.birrevision_players
  for select to authenticated
  using ((select private.birrevision_is_player(game_id)));

create policy birrevision_categories_select_member on public.birrevision_categories
  for select to authenticated
  using ((select private.is_active_member()));

create policy birrevision_rounds_select_player on public.birrevision_rounds
  for select to authenticated
  using ((select private.birrevision_is_player(game_id)));

create policy birrevision_events_select_player on public.birrevision_events
  for select to authenticated
  using ((select private.birrevision_is_player(game_id)));

-- A player always sees their own guess; everyone else's guesses become visible
-- only after the server has moved the round to the revealed state.
create policy birrevision_answers_select_player on public.birrevision_answers
  for select to authenticated
  using (
    (select private.birrevision_is_player(game_id))
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.birrevision_rounds round
        where round.id = round_id and round.status = 'revealed'
      )
    )
  );

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'birrevision_games', 'birrevision_players', 'birrevision_rounds',
    'birrevision_events'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

create or replace function private.birrevision_lock(p_game_id uuid)
returns public.birrevision_games
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
begin
  perform pg_advisory_xact_lock(hashtext(p_game_id::text));
  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;
  if v_game.game_id is null then
    raise exception 'Partita non trovata' using errcode = '22023';
  end if;
  return v_game;
end;
$$;

revoke all on function private.birrevision_lock(uuid) from public;
grant execute on function private.birrevision_lock(uuid) to service_role;

create or replace function private.birrevision_log(
  p_game_id uuid,
  p_kind text,
  p_round_id uuid default null,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.birrevision_events (game_id, kind, round_id, payload)
  values (p_game_id, p_kind, p_round_id, coalesce(p_payload, '{}'::jsonb));
  update public.birrevision_games
  set event_version = event_version + 1
  where game_id = p_game_id;
end;
$$;

revoke all on function private.birrevision_log(uuid, text, uuid, jsonb) from public;
grant execute on function private.birrevision_log(uuid, text, uuid, jsonb) to service_role;

-- Accents, punctuation, apostrophes and whitespace are normalised on the
-- server so "Funiculì Funiculà" and "funiculi funicula" match.
create or replace function private.birrevision_normalize(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(
      translate(
        lower(coalesce(p_text, '')),
        'àáâäèéëêìíîïòóôöùúûüçñ''’',
        'aaaaeeeeiiiioooouuunc  '
      ),
      '[^a-z0-9 ]', ' ', 'g'
    ),
    '\s+', ' ', 'g'
  ));
$$;

revoke all on function private.birrevision_normalize(text) from public;
grant execute on function private.birrevision_normalize(text) to authenticated, service_role;

create or replace function private.birrevision_matches(
  p_guess text,
  p_expected text,
  p_aliases text[]
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_guess = private.birrevision_normalize(p_expected)
    or exists (
      select 1 from unnest(coalesce(p_aliases, '{}'::text[])) as alias
      where private.birrevision_normalize(alias) = p_guess
    );
$$;

revoke all on function private.birrevision_matches(text, text, text[]) from public;
grant execute on function private.birrevision_matches(text, text, text[]) to service_role;

-- Replaceable audio-provider hook. A licensed provider can redefine this to
-- return a short-lived signed URL; credentials never reach the browser.
create or replace function private.birrevision_clip_url(p_clip_path text)
returns text
language sql
stable
set search_path = ''
as $$
  select p_clip_path;
$$;

revoke all on function private.birrevision_clip_url(text) from public;
grant execute on function private.birrevision_clip_url(text) to service_role;

create or replace function private.birrevision_room_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  loop
    v_code := upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6));
    exit when not exists (
      select 1 from public.birrevision_games game where game.room_code = v_code
    );
  end loop;
  return v_code;
end;
$$;

revoke all on function private.birrevision_room_code() from public;
grant execute on function private.birrevision_room_code() to service_role;

-- ---------------------------------------------------------------------------
-- Read models. No unrevealed answer ever leaves these functions.
-- ---------------------------------------------------------------------------

create or replace function public.birrevision_categories()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', category.slug, 'label', category.label
  ) order by category.position), '[]'::jsonb)
  from public.birrevision_categories category
  where category.active
    and (select private.is_active_member());
$$;

revoke all on function public.birrevision_categories() from public;
grant execute on function public.birrevision_categories() to authenticated;

create or replace function public.birrevision_get_state(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
  v_user uuid := (select auth.uid());
  v_players jsonb;
  v_rounds jsonb;
  v_reveals jsonb;
  v_my_answers jsonb;
  v_visible_answers jsonb;
  v_events jsonb;
  v_host_name text;
  v_my_reward jsonb;
begin
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;

  select game.* into v_game from public.birrevision_games game where game.game_id = p_game_id;

  select profile.display_name into v_host_name
  from public.profiles profile where profile.id = v_game.host_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'userId', player.user_id,
    'displayName', coalesce(profile.display_name, 'Giocatore'),
    'ready', player.ready,
    'salsicce', player.salsicce,
    'online', player.last_seen_at is not null
      and player.last_seen_at > now() - make_interval(secs => v_game.heartbeat_timeout_seconds),
    'isHost', player.user_id = v_game.host_id,
    'answeredCount', player.answered_count
  ) order by player.salsicce desc, player.response_ms_total asc, player.user_id), '[]'::jsonb)
  into v_players
  from public.birrevision_players player
  left join public.profiles profile on profile.id = player.user_id
  where player.game_id = p_game_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', round.id,
    'roundNo', round.round_no,
    'status', round.status,
    'startAt', round.start_at,
    'revealAt', round.reveal_at,
    'clipUrl', case
      when round.start_at is not null and round.status <> 'upcoming'
        then private.birrevision_clip_url(song.clip_path) else null end,
    'clipOffsetSeconds', round.clip_offset_seconds,
    'clipDurationSeconds', round.clip_duration_seconds,
    'answerSeconds', v_game.answer_seconds
  ) order by round.round_no), '[]'::jsonb)
  into v_rounds
  from public.birrevision_rounds round
  join public.birrevision_songs song on song.id = round.song_id
  where round.game_id = p_game_id;

  -- The correct answer exists only for rounds the server has already revealed.
  select coalesce(jsonb_object_agg(round.id::text, jsonb_build_object(
    'title', song.title, 'artist', song.artist
  )), '{}'::jsonb)
  into v_reveals
  from public.birrevision_rounds round
  join public.birrevision_songs song on song.id = round.song_id
  where round.game_id = p_game_id and round.status = 'revealed';

  select coalesce(jsonb_object_agg(answer.round_id::text, jsonb_build_object(
    'title', answer.title_input,
    'artist', answer.artist_input,
    'submittedAt', answer.submitted_at
  )), '{}'::jsonb)
  into v_my_answers
  from public.birrevision_answers answer
  where answer.game_id = p_game_id and answer.user_id = v_user;

  select coalesce(jsonb_object_agg(grouped.round_id, grouped.answers), '{}'::jsonb)
  into v_visible_answers
  from (
    select answer.round_id::text as round_id,
           jsonb_agg(jsonb_build_object(
             'userId', answer.user_id,
             'displayName', coalesce(profile.display_name, 'Giocatore'),
             'title', answer.title_input,
             'artist', answer.artist_input,
             'salsicce', answer.salsicce_awarded
           ) order by answer.salsicce_awarded desc, answer.user_id) as answers
    from public.birrevision_answers answer
    left join public.profiles profile on profile.id = answer.user_id
    join public.birrevision_rounds round on round.id = answer.round_id
    where answer.game_id = p_game_id and round.status = 'revealed'
    group by answer.round_id
  ) grouped;

  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', event.kind,
    'roundId', event.round_id,
    'payload', event.payload,
    'createdAt', event.created_at
  ) order by event.created_at desc), '[]'::jsonb)
  into v_events
  from (
    select * from public.birrevision_events event
    where event.game_id = p_game_id order by event.created_at desc limit 30
  ) event;

  select jsonb_build_object(
    'eligibleSalsicce', reward.eligible_salsicce,
    'conversionRate', reward.conversion_rate,
    'birreAwarded', reward.birre_awarded,
    'salsicceRemainder', reward.salsicce_remainder
  ) into v_my_reward
  from public.birrevision_rewards reward
  where reward.game_id = p_game_id and reward.user_id = v_user;

  return jsonb_build_object(
    'id', v_game.game_id,
    'code', v_game.room_code,
    'title', v_game.title,
    'phase', v_game.phase,
    'hostId', v_game.host_id,
    'hostName', v_host_name,
    'isHost', v_game.host_id = v_user,
    'categories', v_game.categories,
    'roundsTotal', v_game.rounds_total,
    'minPlayers', v_game.min_players,
    'heartbeatTimeoutSeconds', v_game.heartbeat_timeout_seconds,
    'answerSeconds', v_game.answer_seconds,
    'leadSeconds', v_game.lead_seconds,
    'conversionRate', v_game.conversion_rate,
    'rules', v_game.rules,
    'currentRoundId', v_game.current_round_id,
    'eventVersion', v_game.event_version,
    'startedAt', v_game.started_at,
    'finishedAt', v_game.finished_at,
    'pausedAt', v_game.paused_at,
    'serverNow', now(),
    'players', v_players,
    'rounds', v_rounds,
    'reveals', v_reveals,
    'myAnswers', v_my_answers,
    'visibleAnswers', v_visible_answers,
    'events', v_events,
    'result', v_game.result,
    'myReward', v_my_reward
  );
end;
$$;

revoke all on function public.birrevision_get_state(uuid) from public;
grant execute on function public.birrevision_get_state(uuid) to authenticated;

create or replace function public.birrevision_list_my_games()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', game.game_id,
    'code', game.room_code,
    'title', game.title,
    'phase', game.phase,
    'roundsTotal', game.rounds_total,
    'hostId', game.host_id,
    'createdAt', game.created_at
  ) order by game.created_at desc), '[]'::jsonb)
  from public.birrevision_games game
  where (select private.birrevision_is_player(game.game_id));
$$;

revoke all on function public.birrevision_list_my_games() from public;
grant execute on function public.birrevision_list_my_games() to authenticated;

-- ---------------------------------------------------------------------------
-- Lobby RPCs
-- ---------------------------------------------------------------------------

create or replace function public.birrevision_create(
  p_title text,
  p_categories text[],
  p_rounds integer default 10,
  p_min_players integer default 1,
  p_heartbeat_timeout integer default 30,
  p_answer_seconds integer default 30,
  p_lead_seconds integer default 8,
  p_conversion_rate integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_slugs text[];
  v_game_id uuid;
  v_code text;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'Titolo non valido' using errcode = '22023';
  end if;
  if p_categories is null or coalesce(array_length(p_categories, 1), 0) = 0
     or coalesce(array_length(p_categories, 1), 0) > 10 then
    raise exception 'Scegli almeno una categoria' using errcode = '22023';
  end if;
  if p_rounds is null or p_rounds not between 1 and 20
     or p_min_players is null or p_min_players not between 1 and 8
     or p_heartbeat_timeout is null or p_heartbeat_timeout not between 10 and 120
     or p_answer_seconds is null or p_answer_seconds not between 10 and 120
     or p_lead_seconds is null or p_lead_seconds not between 3 and 30
     or p_conversion_rate is null or p_conversion_rate not between 10 and 1000 then
    raise exception 'Impostazioni non valide' using errcode = '22023';
  end if;

  select array(select distinct btrim(slug) from unnest(p_categories) as slug) into v_slugs;
  if exists (
    select 1 from unnest(v_slugs) as slug
    where not exists (
      select 1 from public.birrevision_categories category
      where category.slug = slug and category.active
    )
  ) then
    raise exception 'Categoria non valida' using errcode = '22023';
  end if;

  insert into public.special_games (kind, creator_id, title)
  values ('birrevision', v_user, v_title)
  returning id into v_game_id;

  v_code := private.birrevision_room_code();

  insert into public.birrevision_games (
    game_id, phase, host_id, room_code, title, categories, rounds_total,
    min_players, heartbeat_timeout_seconds, answer_seconds, lead_seconds,
    conversion_rate
  ) values (
    v_game_id, 'lobby', v_user, v_code, v_title, v_slugs, p_rounds,
    p_min_players, p_heartbeat_timeout, p_answer_seconds, p_lead_seconds,
    p_conversion_rate
  );

  insert into public.game_participants (game_id, user_id) values (v_game_id, v_user);
  insert into public.birrevision_players (game_id, user_id, ready, last_seen_at)
  values (v_game_id, v_user, true, now());

  perform private.birrevision_log(v_game_id, 'game_created', null,
    jsonb_build_object('code', v_code, 'rounds', p_rounds));

  return jsonb_build_object('gameId', v_game_id, 'code', v_code);
end;
$$;

revoke all on function public.birrevision_create(text, text[], integer, integer, integer, integer, integer, integer) from public;
grant execute on function public.birrevision_create(text, text[], integer, integer, integer, integer, integer, integer) to authenticated;

create or replace function public.birrevision_join(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_count integer;
begin
  if v_user is null or not private.is_active_member() then
    raise exception 'Member required' using errcode = '42501';
  end if;
  if p_code is null or btrim(p_code) = '' then
    raise exception 'Codice stanza non valido' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('birrevision-code:' || upper(btrim(p_code))));
  select game.* into v_game
  from public.birrevision_games game
  where game.room_code = upper(btrim(p_code));
  if v_game.game_id is null then
    raise exception 'Stanza non trovata' using errcode = '22023';
  end if;
  if v_game.phase <> 'lobby' then
    raise exception 'La partita è già iniziata' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.birrevision_players player
    where player.game_id = v_game.game_id and player.user_id = v_user
  ) then
    return v_game.game_id;
  end if;

  select count(*) into v_count
  from public.birrevision_players player where player.game_id = v_game.game_id;
  if v_count >= 8 then
    raise exception 'La stanza è piena' using errcode = '55000';
  end if;

  insert into public.game_participants (game_id, user_id)
  values (v_game.game_id, v_user)
  on conflict (game_id, user_id) do nothing;
  insert into public.birrevision_players (game_id, user_id, ready, last_seen_at)
  values (v_game.game_id, v_user, false, now());

  perform private.birrevision_log(v_game.game_id, 'player_joined', null,
    jsonb_build_object('userId', v_user));
  return v_game.game_id;
end;
$$;

revoke all on function public.birrevision_join(text) from public;
grant execute on function public.birrevision_join(text) to authenticated;

create or replace function public.birrevision_set_ready(p_game_id uuid, p_ready boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
begin
  v_game := private.birrevision_lock(p_game_id);
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;
  if v_game.phase <> 'lobby' then
    raise exception 'Non puoi cambiare la preparazione ora' using errcode = '55000';
  end if;

  update public.birrevision_players
  set ready = coalesce(p_ready, false), last_seen_at = now()
  where game_id = p_game_id and user_id = v_user;

  perform private.birrevision_log(p_game_id, 'ready_changed', null,
    jsonb_build_object('userId', v_user, 'ready', coalesce(p_ready, false)));
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_set_ready(uuid, boolean) from public;
grant execute on function public.birrevision_set_ready(uuid, boolean) to authenticated;

create or replace function public.birrevision_leave(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
  v_remaining integer;
begin
  v_game := private.birrevision_lock(p_game_id);
  if v_user is null or not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;
  if v_game.phase <> 'lobby' then
    raise exception 'Non puoi lasciare la partita ora' using errcode = '55000';
  end if;

  delete from public.game_participants where game_id = p_game_id and user_id = v_user;
  delete from public.birrevision_players where game_id = p_game_id and user_id = v_user;
  perform private.birrevision_log(p_game_id, 'player_left', null,
    jsonb_build_object('userId', v_user));

  select count(*) into v_remaining
  from public.birrevision_players player where player.game_id = p_game_id;
  if v_remaining = 0 then
    update public.birrevision_games set phase = 'cancelled' where game_id = p_game_id;
    update public.special_games set status = 'cancelled' where id = p_game_id;
    perform private.birrevision_log(p_game_id, 'game_cancelled', null, '{}'::jsonb);
  elsif v_game.host_id = v_user then
    perform private.birrevision_elect_host(p_game_id, v_user);
  end if;
end;
$$;

revoke all on function public.birrevision_leave(uuid) from public;
grant execute on function public.birrevision_leave(uuid) to authenticated;

create or replace function public.birrevision_heartbeat(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_game public.birrevision_games;
begin
  if v_user is null or not (select private.birrevision_is_player(p_game_id)) then
    return;
  end if;
  v_game := private.birrevision_lock(p_game_id);
  update public.birrevision_players
  set last_seen_at = now()
  where game_id = p_game_id and user_id = v_user;
  -- Host failover is part of the heartbeat so a stale host is replaced
  -- promptly without waiting for the fallback sweep.
  perform private.birrevision_elect_host(p_game_id, null);
end;
$$;

revoke all on function public.birrevision_heartbeat(uuid) from public;
grant execute on function public.birrevision_heartbeat(uuid) to authenticated;

create or replace function public.birrevision_claim_host(p_game_id uuid, p_expected_host uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.birrevision_games;
begin
  v_game := private.birrevision_lock(p_game_id);
  if not (select private.birrevision_is_player(p_game_id)) then
    raise exception 'Non giochi in questa partita' using errcode = '42501';
  end if;
  -- A stale claim is harmless: the server keeps its current host and the
  -- caller receives fresh state on the next refresh.
  perform private.birrevision_elect_host(p_game_id, p_expected_host);
  return public.birrevision_get_state(p_game_id);
end;
$$;

revoke all on function public.birrevision_claim_host(uuid, uuid) from public;
grant execute on function public.birrevision_claim_host(uuid, uuid) to authenticated;
