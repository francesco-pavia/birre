-- Cronache di Birre: a weekly, group-visible journal. Generation is owned by
-- the database: scheduled maintenance creates a deterministic demo draft at
-- Monday 12:00 Europe/Zurich until an AI provider is configured. Members read
-- only published journals; Creator/Administrators review drafts.

create table public.cronache (
  week_start date primary key,
  status text not null default 'draft'
    check (status in ('draft', 'published')),
  generator text not null default 'stub'
    check (generator in ('stub', 'ai')),
  content text not null
    check (char_length(btrim(content)) between 1 and 12000),
  model text,
  prompt_version text not null default 'stub-v1',
  generated_at timestamptz not null default now(),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  -- published_by may become null if the publishing administrator is removed;
  -- the journal itself stays in the group's history.
  constraint cronache_published_at check (
    (status = 'published' and published_at is not null)
    or (status = 'draft' and published_at is null and published_by is null)
  )
);

create index cronache_status_week_idx
  on public.cronache (status, week_start desc);

alter table public.cronache enable row level security;

-- Active members read published journals. Administrators also see drafts.
-- There are no client write policies: all writes go through trusted RPCs.
create policy cronache_select on public.cronache
  for select to authenticated
  using (
    (status = 'published' and (select private.is_active_member()))
    or (select private.is_admin())
  );

grant select on public.cronache to authenticated;
grant all on public.cronache to service_role;

alter publication supabase_realtime add table public.cronache;

-- ---------------------------------------------------------------------------
-- Demo generator. The 30-second maintenance job calls this; the guard makes
-- it fire only in the first five minutes after 12:00 on Monday in the group's timezone, so daylight
-- saving never shifts the release and retries cannot duplicate a week.
-- ---------------------------------------------------------------------------

create or replace function private.cronache_demo_text(p_week date, p_label text)
returns text
language sql
stable
set search_path = ''
as $$
  select format(
    'CRONACHE DI BIRRE — %s%s%sSettimana dal %s al %s.%s%s%sLa settimana è finita: chi ha giocato ha giocato, chi no ha ancora tempo per rimediare. Birre, sondaggi, sfide e partite sono negli archivi del gruppo.%s%sLa vera cronaca, quella con le battute, arriva quando il Mastro Birraio configura il generatore AI.%s',
    upper(p_label),
    chr(10), chr(10),
    to_char(p_week, 'DD/MM/YYYY'),
    to_char(p_week + 7, 'DD/MM/YYYY'),
    chr(10), chr(10), chr(10),
    chr(10), chr(10),
    chr(10)
  );
$$;

create or replace function private.ensure_cronache_draft(p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp without time zone := p_at at time zone 'Europe/Zurich';
  v_week date := private.zurich_week_start(p_at);
begin
  if extract(isodow from v_local) <> 1 then return; end if;
  if extract(hour from v_local) <> 12 or extract(minute from v_local) > 5 then
    return;
  end if;

  insert into public.cronache (
    week_start, status, generator, content, model, prompt_version, generated_at
  )
  values (
    v_week - 7,
    'draft',
    'stub',
    private.cronache_demo_text(v_week - 7, 'Cronaca dimostrativa'),
    null,
    'stub-v1',
    now()
  )
  on conflict (week_start) do update
    set content = excluded.content,
        generated_at = now(),
        status = 'draft'
    where cronache.status = 'draft'
      and cronache.generator = 'stub';
end;
$$;

revoke all on function private.ensure_cronache_draft(timestamptz) from public, anon, authenticated;
grant execute on function private.ensure_cronache_draft(timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Administrator-facing RPCs.
-- ---------------------------------------------------------------------------

create or replace function public.generate_cronache_draft(p_week_start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current date := private.zurich_week_start(now());
  v_label text;
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono generare le Cronache';
  end if;
  if p_week_start not in (v_current, v_current - 7) then
    raise exception 'Settimana non valida per la generazione';
  end if;

  v_label := case when p_week_start = v_current
    then 'Cronaca dimostrativa — settimana in corso'
    else 'Cronaca dimostrativa'
  end;

  insert into public.cronache (
    week_start, status, generator, content, model, prompt_version, generated_at
  )
  values (
    p_week_start, 'draft', 'stub',
    private.cronache_demo_text(p_week_start, v_label),
    null, 'stub-v1', now()
  )
  on conflict (week_start) do update
    set content = excluded.content,
        generated_at = now(),
        status = 'draft'
    where cronache.status = 'draft'
      and cronache.generator = 'stub';

  if not found then
    raise exception 'Questa settimana ha già una cronaca pubblicata o generata con AI';
  end if;
end;
$$;

create or replace function public.save_cronache_draft(
  p_week_start date,
  p_content text,
  p_generator text,
  p_model text,
  p_prompt_version text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current date := private.zurich_week_start(now());
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono salvare le Cronache';
  end if;
  if p_week_start not in (v_current, v_current - 7) then
    raise exception 'Settimana non valida per la generazione';
  end if;
  if char_length(btrim(p_content)) not between 1 and 12000
     or p_generator not in ('stub', 'ai')
     or char_length(coalesce(p_prompt_version, '')) > 80
     or char_length(coalesce(p_model, '')) > 120 then
    raise exception 'Contenuto della cronaca non valido';
  end if;

  insert into public.cronache (
    week_start, status, generator, content, model, prompt_version, generated_at
  )
  values (
    p_week_start, 'draft', p_generator, btrim(p_content),
    nullif(p_model, ''), p_prompt_version, now()
  )
  on conflict (week_start) do update
    set content = excluded.content,
        generator = excluded.generator,
        model = excluded.model,
        prompt_version = excluded.prompt_version,
        generated_at = now(),
        status = 'draft'
    where cronache.status = 'draft';

  if not found then
    raise exception 'Questa settimana ha già una cronaca pubblicata';
  end if;
end;
$$;

create or replace function public.publish_cronache(p_week_start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono pubblicare le Cronache';
  end if;

  update public.cronache
    set status = 'published',
        published_at = now(),
        published_by = auth.uid()
    where week_start = p_week_start
      and status = 'draft';

  if not found then
    raise exception 'Nessuna bozza da pubblicare per questa settimana';
  end if;
end;
$$;

create or replace function public.discard_cronache(p_week_start date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono eliminare le bozze';
  end if;

  delete from public.cronache
    where week_start = p_week_start
      and status = 'draft';
end;
$$;

create or replace function public.remove_demo_cronache()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_removed integer;
begin
  if not private.is_admin() then
    raise exception 'Solo Mastro Birraio e Salsicciari Maggiori possono rimuovere le cronache dimostrative';
  end if;

  delete from public.cronache where generator = 'stub';
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.generate_cronache_draft(date) from public, anon, authenticated;
revoke all on function public.save_cronache_draft(date, text, text, text, text) from public, anon, authenticated;
revoke all on function public.publish_cronache(date) from public, anon, authenticated;
revoke all on function public.discard_cronache(date) from public, anon, authenticated;
revoke all on function public.remove_demo_cronache() from public, anon, authenticated;
grant execute on function public.generate_cronache_draft(date) to authenticated;
grant execute on function public.save_cronache_draft(date, text, text, text, text) to authenticated;
grant execute on function public.publish_cronache(date) to authenticated;
grant execute on function public.discard_cronache(date) to authenticated;
grant execute on function public.remove_demo_cronache() to authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled maintenance: ensure the Monday noon draft exists. Redefinition of
-- the whole function follows the convention used by previous migrations.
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
  v_intesa_game uuid;
begin
  perform private.ensure_season(private.current_season_month());
  perform private.ensure_team_week(now());
  perform private.notify_due_daily_activity();

  perform private.sweep_game_invites();
  perform private.sweep_expired_bets();

  perform private.sweep_expired_confessions();

  for v_intesa_game in
    select state.game_id
    from public.game_intesa_state state
    join public.special_games game on game.id = state.game_id
    where game.status = 'active'
      and not state.finished
      and exists (
        select 1 from public.game_intesa_rounds round
        where round.game_id = state.game_id
          and round.round_no = state.current_round
          and round.resolved_at is null
          and round.ends_at <= now()
      )
  loop
    perform private.advance_intesa_round(v_intesa_game, 'timeout');
  end loop;

  perform private.close_due_daily_activities();

  for v_week_id in
    select week.id
    from public.team_weeks week
    where week.status = 'open'
      and week.ends_at <= now()
    order by week.starts_at
  loop
    perform private.finalize_team_week(v_week_id, now());
  end loop;

  for v_month in
    select season.month_start
    from public.seasons season
    where season.status = 'active'
      and season.month_end < private.current_zurich_date()
    order by season.month_start
  loop
    perform private.close_season(v_month, now());
  end loop;

  -- Monday 12:00 Zurich, inside the guard in ensure_cronache_draft.
  perform private.ensure_cronache_draft(now());
end;
$$;
