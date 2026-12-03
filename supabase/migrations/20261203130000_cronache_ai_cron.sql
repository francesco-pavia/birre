-- Wire the Monday Cronache generation to the app's AI adapter.
--
-- The app writes the origin and shared secret into cronache_delivery_config
-- only when all CRONACHE_AI_* values and CRONACHE_CRON_SECRET are configured.
-- When that row is enabled, SQL no longer creates a demo draft and pg_cron
-- calls /api/cronache/generate instead. Without it, the demo fallback remains.

create table public.cronache_delivery_config (
  id boolean primary key default true check (id),
  origin text not null check (
    origin like 'https://%' or origin like 'http://localhost:%' or origin like 'http://127.0.0.1:%'
  ),
  secret text not null check (char_length(secret) between 16 and 200),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.cronache_delivery_config enable row level security;
revoke all on table public.cronache_delivery_config from public, anon, authenticated;
grant all on table public.cronache_delivery_config to service_role;

-- Skip the local demo draft when the HTTP generator is configured.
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
  if exists (select 1 from public.cronache_delivery_config c where c.id and c.enabled) then
    return;
  end if;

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

-- The trusted HTTP generator calls this through service_role, which has no
-- auth.uid(). Allow that role explicitly while keeping member writes blocked.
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
  v_is_service_role boolean := coalesce(
    current_setting('request.jwt.claim.role', true),
    ''
  ) = 'service_role';
begin
  if not v_is_service_role and not private.is_admin() then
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

revoke all on function public.save_cronache_draft(date, text, text, text, text) from public, anon;
grant execute on function public.save_cronache_draft(date, text, text, text, text) to authenticated, service_role;

-- Monday 12:00 Zurich is 11:00 UTC in winter and 10:00 UTC in summer. The
-- endpoint repeats the local-noon guard, so only one of the two runs acts.
do $$
declare
  v_command text;
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'net' and p.proname = 'http_post'
  ) then
    v_command := $cmd$
      select net.http_post(
        url := c.origin || '/api/cronache/generate',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cronache-secret', c.secret
        ),
        body := '{}'::jsonb
      )
      from public.cronache_delivery_config c
      where c.id and c.enabled
    $cmd$;
  else
    v_command := $cmd$
      select extensions.http_post(
        url := c.origin || '/api/cronache/generate',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cronache-secret', c.secret
        ),
        body := '{}'::jsonb
      )
      from public.cronache_delivery_config c
      where c.id and c.enabled
    $cmd$;
  end if;

  -- cron.schedule upserts by job name.
  perform cron.schedule('birre-cronache-generate', '0 10,11 * * 1', v_command);
end;
$$;
